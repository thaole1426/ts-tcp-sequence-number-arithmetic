/**
 * TCP sequence number arithmetic.
 *
 * TCP sequence numbers are unsigned 32-bit values that wrap around. RFC 1982
 * serial number arithmetic defines how comparisons work across that wrap.
 * The window calculations TCP performs (is this segment in the receive window?
 * how far ahead is this ACK?) all depend on interpreting the *distance* between
 * two sequence numbers as a signed offset in the range [-2^31, 2^31-1], not as
 * a plain integer subtraction.
 *
 * The central decision here: distances are always computed modulo 2^32 and
 * then mapped into the signed half-open range (-2^31, 2^31]. That means a
 * difference of exactly 2^31 is treated as *before* (negative), because the
 * RFC 1982 rule is that when two numbers are exactly half a space apart their
 * order is undefined and a consistent tie-break must be chosen. Choosing
 * "before" keeps the comparison antisymmetric and total, which is what window
 * checks need.
 */

/** The size of the sequence number space, 2^32. */
export const SEQ_MODULUS = 0x100000000;

/** Half the sequence space, 2^31. Differences of exactly this size are ambiguous. */
export const SEQ_HALF = 0x80000000;

/**
 * Reduce any integer to a valid unsigned 32-bit sequence number.
 *
 * Using `>>> 0` rather than `%` is deliberate: JavaScript's `%` preserves the
 * sign of the dividend, so `-1 % 2**32` is `-1`, not `4294967295`. The
 * unsigned right shift coerces through ToUint32, which is exactly the modulo
 * 2^32 we want for negative and large inputs alike.
 *
 * @param {number} n
 * @returns {number} an integer in [0, 2^32)
 */
function toUint32(n) {
  if (!Number.isFinite(n)) {
    throw new TypeError('sequence number must be a finite number');
  }
  return n >>> 0;
}

/**
 * Signed distance from `a` to `b` with wraparound.
 *
 * The result is in [-2^31+1, 2^31] under the chosen convention: a forward
 * distance of exactly 2^31 is represented as -2^31 (i.e. `b` is considered
 * before `a`). Callers that need a plain non-negative magnitude should use
 * seqDistance.
 *
 * @param {number} a
 * @param {number} b
 * @returns {number} signed offset in (-2^31, 2^31]
 */
export function seqDiff(a, b) {
  const raw = (toUint32(b) - toUint32(a)) >>> 0;
  // raw is in [0, 2^32). Map to signed range by subtracting the modulus when
  // the value lands in the upper half. The strict `>` means raw === 2^31
  // stays positive here; we then fold it to -2^31 via the explicit branch so
  // the tie-break is visible rather than hidden in a comparison operator.
  if (raw > SEQ_HALF) {
    return raw - SEQ_MODULUS;
  }
  if (raw === SEQ_HALF) {
    return -SEQ_HALF;
  }
  return raw;
}

/**
 * Add a (possibly negative or large) offset to a sequence number.
 *
 * @param {number} seq
 * @param {number} offset
 * @returns {number} the wrapped sequence number
 */
export function seqAdd(seq, offset) {
  return (toUint32(seq) + Math.trunc(offset)) >>> 0;
}

/**
 * True when `a` precedes `b` in sequence space.
 *
 * The half-space tie is resolved as "not before": when the distance is
 * exactly 2^31 the two numbers are unordered, and we report false so that
 * isBefore and isAfter are never both true for the same pair.
 *
 * @param {number} a
 * @param {number} b
 * @returns {boolean}
 */
export function isBefore(a, b) {
  const d = seqDiff(a, b);
  return d > 0 && d !== SEQ_HALF;
}

/**
 * True when `a` follows `b` in sequence space.
 *
 * The half-space tie is resolved as "not after": when the distance is
 * exactly 2^31 the two numbers are unordered, and we report false so that
 * isBefore and isAfter are never both true for the same pair.
 *
 * @param {number} a
 * @param {number} b
 * @returns {boolean}
 */
export function isAfter(a, b) {
  const d = seqDiff(a, b);
  return d < 0 && d !== -SEQ_HALF;
}

/**
 * Unsigned magnitude of the distance between two sequence numbers.
 *
 * This is the value window checks usually want: "how many bytes apart are
 * these?" without caring about direction. It is in [0, 2^31].
 *
 * @param {number} a
 * @param {number} b
 * @returns {number}
 */
export function seqDistance(a, b) {
  const d = seqDiff(a, b);
  return d < 0 ? -d : d;
}

/**
 * Test whether `seq` falls inside the half-open receive window
 * [start, start + size).
 *
 * `size` is clamped to the representable window range [0, 2^31]. A size of
 * zero is an empty window and always returns false; a size of 2^31 covers
 * exactly half the space and includes the start but not the point half a
 * space away, matching the half-open interval.
 *
 * The window may wrap past 2^32; the arithmetic handles that naturally.
 *
 * @param {number} seq
 * @param {number} start
 * @param {number} size
 * @returns {boolean}
 */
export function inWindow(seq, start, size) {
  if (!Number.isFinite(size) || size < 0) {
    throw new RangeError('window size must be a finite non-negative number');
  }
  const clamped = size > SEQ_HALF ? SEQ_HALF : Math.trunc(size);
  if (clamped === 0) {
    return false;
  }
  const offset = seqDiff(start, seq);
  // offset > 0 means seq is ahead of start; offset < 0 means behind.
  // Inside the window when seq is at or ahead of start by less than size.
  if (offset < 0) {
    return false;
  }
  return offset < clamped;
}
