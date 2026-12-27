// Reads a movement's keyframes at any moment. A key that leaves something out keeps the last value.
import { cycle } from './math';
import type { Side } from './skeleton';
import type { Key, Move } from './types';

/** Fills the gaps of a sparse track: from the key before, wrapping around the repetition. */
function filled<T>(keys: readonly Key[], read: (key: Key) => T | undefined): T[] | null {
  let last: T | undefined;
  for (const key of keys) last = read(key) ?? last;
  if (last === undefined) return null;
  // The first key takes the first value there is, not the end of the repetition.
  let current: T = keys.map(read).find((value) => value !== undefined) ?? last;
  return keys.map((key) => (current = read(key) ?? current));
}

export type Timeline = {
  number: (read: (key: Key) => number | undefined, otherwise?: number) => number;
  numbers: (
    read: (key: Key) => readonly (number | undefined)[] | undefined,
    otherwise: readonly number[],
  ) => number[];
  /** Turns each key into a point first, then moves between the points. */
  track: <T>(read: (key: Key) => T | undefined) => T[] | null;
  between: (values: readonly number[]) => number;
};

export function timelineAt(move: Move, time: number): Timeline {
  const { keys, duration } = move;
  const now = ((time % duration) + duration) % duration;
  const times = keys.map((key) => key.t);
  const between = (values: readonly number[]) => cycle(times, values, now, duration);
  return {
    between,
    track: (read) => filled(keys, read),
    number: (read, otherwise = 0) => {
      const values = filled(keys, read);
      return values ? between(values) : otherwise;
    },
    numbers: (read, otherwise) => {
      const values = filled(keys, read);
      if (!values) return [...otherwise];
      return otherwise.map((_, i) => between(values.map((value) => value[i] ?? 0)));
    },
  };
}

type SidedName =
  'hand' | 'palm' | 'wrist' | 'shrug' | 'grip' | 'swing' | 'fingers' | 'foot' | 'knee' | 'weight';

/** The value for one side, else the one for both. */
export function sided<Name extends SidedName>(name: Name, side: Side) {
  return (key: Key): Key[Name] => (key[`${name}${side}`] as Key[Name]) ?? key[name];
}
