# ts-tcp-sequence-number-arithmetic

Compares and adds TCP sequence numbers using unsigned 32-bit wraparound
semantics, for window calculations.

```js
import {
  seqAdd,
  seqDiff,
  isBefore,
  isAfter,
  seqDistance,
  inWindow
} from 'ts-tcp-sequence-number-arithmetic';

// A segment arrives 8 bytes ahead of the current ACK point, wrapping past 2^32.
seqAdd(0xfffffff8, 0x10);          // 8
seqDiff(0xfffffff8, 8);            // 16
isBefore(0xfffffff8, 8);           // true
isAfter(8, 0xfffffff8);            // true
seqDistance(0xfffffff8, 8);        // 16

// Is sequence number 12 inside the receive window starting at 8, size 16?
inWindow(12, 8, 16);               // true
inWindow(24, 8, 16);               // false, end is exclusive
```

## Why this exists

TCP sequence numbers are 32-bit and wrap. Naive subtraction gives the wrong
answer across the wrap: `0xfffffff8 - 8` is a huge positive number, not `-16`.
Every window check in a TCP stack needs the *signed* distance modulo 2^32, and
that is what `seqDiff` returns. `seqAdd`, `isBefore`, `isAfter`, `seqDistance`
and `inWindow` are built on top of it.

The trade-off is the half-space tie. RFC 1982 says two sequence numbers exactly
2^31 apart have no defined order. Rather than throw, this library picks one
interpretation and applies it everywhere: a distance of exactly 2^31 is treated
as negative, so `isBefore` and `isAfter` are both false for such a pair and
`seqDistance` reports 2^31. This keeps the ordering total and antisymmetric,
which is what a window check needs to stay correct. Pick a different tie-break
and you must change `seqDiff` in one place; every other function follows.

## The awkward edge

`inWindow(seq, start, size)` is a half-open interval: the start is included and
`start + size` is not. A zero-size window is empty and always returns false. A
size of 2^31 or larger is clamped to 2^31, because a window can never cover
more than half the sequence space without becoming ambiguous. If you compute a
window size from a buffer length, that clamp is the one that will surprise you
at the boundary.

All functions coerce their sequence arguments with unsigned 32-bit semantics,
so passing `-1` or `2^32` is equivalent to passing `0xffffffff` or `0`. Passing
`NaN` or `Infinity` throws a `TypeError`; a negative window size throws a
`RangeError`.

## Performance

The window keeps a bounded buffer, so `push` is constant time and memory does not
grow with the length of the stream. `peak` and `trough` are linear in the window
size, which is the trade that keeps `push` cheap.

## Design notes

The window stores values eagerly rather than keeping running aggregates. Running
sums drift with floating point over long streams, and recomputing from a small
buffer is cheap enough that the drift is not worth the speed.

