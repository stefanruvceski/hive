import { useEffect, useRef, useState } from 'react';

import { announce } from '@/lib/announce';
import { knockHaptic } from '@/lib/haptics';

import { knockTimes } from '../../domain/bomb';

/** Before the first knock, so the tick of the clock that just came is not counted with it. */
const LEAD = 400;
/** How long the light stays on for a knock: off for longer, so it never blinks fast. */
const GLOW = 150;

export type Knocking = {
  /** Knocks the two groups into the hand; a second call while it knocks does nothing. */
  play: (knocks: readonly [number, number]) => void;
  /** While it knocks the clock keeps its ticks to itself. */
  busy: boolean;
  /** On for a moment with every knock, for a phone that can not be felt. */
  lit: boolean;
};

/** The knocking of the bomb: heavy taps in the hand, timed by `knockTimes`. */
export function useKnocks(): Knocking {
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [busy, setBusy] = useState(false);
  const [lit, setLit] = useState(false);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );
  const play = (knocks: readonly [number, number]) => {
    if (busy) return;
    setBusy(true);
    // Said only to a screen reader, which may be all its user has of the phone.
    announce(`Kuca ${knocks[0]}, pa ${knocks[1]}`);
    const { at, end } = knockTimes(knocks);
    timers.current = [
      ...at.flatMap((time) => [
        setTimeout(() => {
          knockHaptic();
          setLit(true);
        }, LEAD + time),
        setTimeout(() => setLit(false), LEAD + time + GLOW),
      ]),
      setTimeout(() => setBusy(false), LEAD + end),
    ];
  };
  return { play, busy, lit };
}
