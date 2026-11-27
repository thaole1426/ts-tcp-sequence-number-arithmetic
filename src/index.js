/**
 * Public entry point for ts-tcp-sequence-number-arithmetic.
 *
 * Re-exports the small surface defined in core.js so consumers can import
 * from a single path without reaching into internals.
 */
export {
  SEQ_MODULUS,
  SEQ_HALF,
  isBefore,
  isAfter,
  seqAdd,
  seqDiff,
  seqDistance,
  inWindow
} from './core.js';
