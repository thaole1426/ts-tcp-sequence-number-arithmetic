import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  SEQ_MODULUS,
  SEQ_HALF,
  isBefore,
  isAfter,
  seqAdd,
  seqDiff,
  seqDistance,
  inWindow
} from '../src/index.js';

test('constants match the 32-bit sequence space', () => {
  assert.equal(SEQ_MODULUS, 4294967296);
  assert.equal(SEQ_HALF, 2147483648);
});

test('seqAdd wraps forward past the modulus', () => {
  assert.equal(seqAdd(0xffffffff, 1), 0);
  assert.equal(seqAdd(0xfffffff0, 0x20), 0x10);
});

test('seqAdd wraps backward with negative offsets', () => {
  assert.equal(seqAdd(0, -1), 0xffffffff);
  assert.equal(seqAdd(0x10, -0x20), 0xfffffff0);
});

test('seqAdd normalises inputs that are already out of range', () => {
  assert.equal(seqAdd(SEQ_MODULUS, 0), 0);
  assert.equal(seqAdd(-1, 0), 0xffffffff);
});

test('seqDiff reports small forward and backward offsets', () => {
  assert.equal(seqDiff(100, 150), 50);
  assert.equal(seqDiff(150, 100), -50);
});

test('seqDiff wraps across zero', () => {
  assert.equal(seqDiff(0xfffffff0, 0x10), 0x20);
  assert.equal(seqDiff(0x10, 0xfffffff0), -0x20);
});

test('seqDiff resolves the half-space tie as negative', () => {
  assert.equal(seqDiff(0, SEQ_HALF), -SEQ_HALF);
  assert.equal(seqDiff(SEQ_HALF, 0), -SEQ_HALF);
});

test('isBefore and isAfter are consistent and antisymmetric', () => {
  assert.equal(isBefore(100, 150), true);
  assert.equal(isAfter(100, 150), false);
  assert.equal(isBefore(150, 100), false);
  assert.equal(isAfter(150, 100), true);
});

test('isBefore and isAfter are both false for equal numbers', () => {
  assert.equal(isBefore(42, 42), false);
  assert.equal(isAfter(42, 42), false);
});

test('isBefore and isAfter are both false at the half-space tie', () => {
  assert.equal(isBefore(0, SEQ_HALF), false);
  assert.equal(isAfter(0, SEQ_HALF), false);
  assert.equal(isBefore(SEQ_HALF, 0), false);
  assert.equal(isAfter(SEQ_HALF, 0), false);
});

test('isBefore crosses the wrap boundary', () => {
  assert.equal(isBefore(0xfffffff0, 0x10), true);
  assert.equal(isAfter(0x10, 0xfffffff0), true);
});

test('seqDistance is unsigned and symmetric', () => {
  assert.equal(seqDistance(100, 150), 50);
  assert.equal(seqDistance(150, 100), 50);
  assert.equal(seqDistance(0, 0), 0);
});

test('seqDistance at the half-space tie is exactly 2^31', () => {
  assert.equal(seqDistance(0, SEQ_HALF), SEQ_HALF);
});

test('inWindow accepts a start that is inside the window', () => {
  assert.equal(inWindow(100, 100, 50), true);
});

test('inWindow rejects the exclusive end', () => {
  assert.equal(inWindow(150, 100, 50), false);
  assert.equal(inWindow(149, 100, 50), true);
});

test('inWindow rejects sequence numbers behind the start', () => {
  assert.equal(inWindow(99, 100, 50), false);
  assert.equal(inWindow(0xffffffff, 0, 50), false);
});

test('inWindow handles a window that wraps past the modulus', () => {
  assert.equal(inWindow(0xfffffff0, 0xfffffff0, 0x20), true);
  assert.equal(inWindow(0x5, 0xfffffff0, 0x20), true);
  assert.equal(inWindow(0x10, 0xfffffff0, 0x20), false);
});

test('inWindow treats a zero-size window as empty', () => {
  assert.equal(inWindow(100, 100, 0), false);
});

test('inWindow clamps oversized windows to half the space', () => {
  assert.equal(inWindow(SEQ_HALF - 1, 0, SEQ_MODULUS), true);
  assert.equal(inWindow(SEQ_HALF, 0, SEQ_MODULUS), false);
});

test('inWindow rejects a negative size', () => {
  assert.throws(() => inWindow(0, 0, -1), RangeError);
});

test('seqAdd rejects non-finite sequence numbers', () => {
  assert.throws(() => seqAdd(NaN, 0), TypeError);
  assert.throws(() => seqDiff(Infinity, 0), TypeError);
});
