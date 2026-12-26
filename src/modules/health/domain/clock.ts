// The clock of a ready workout as plain values, so pausing, skipping and a locked phone are easy.
import { type ReadyWorkout, type Stretch, stretchesOf } from '../exercises/ready';

/** Seconds to get to the bell before the first stretch. */
export const LEAD_IN = 5;

export type ClockState = {
  stretches: readonly Stretch[];
  /** Index of the stretch going on; -1 while getting ready. */
  at: number;
  /** When it ends (ms); null while the user decides, or paused. */
  until: number | null;
  /** Milliseconds left while paused. */
  left: number | null;
  /** How many times each station was done. */
  done: readonly number[];
  finished: boolean;
};

export function startClock(workout: ReadyWorkout, now: number): ClockState {
  return {
    stretches:
      workout.style === 'amrap'
        ? [{ kind: 'work', station: 0, round: 0, seconds: workout.minutes * 60 }]
        : stretchesOf(workout),
    at: -1,
    until: now + LEAD_IN * 1000,
    left: null,
    done: workout.stations.map(() => 0),
    finished: false,
  };
}

const count = (done: readonly number[], station: number) =>
  done.map((times, index) => (index === station ? times + 1 : times));

/** The stretch is over: counts it and starts the next one where this one ended. */
export function nextStretch(state: ClockState, now: number, counted = true): ClockState {
  const current = state.stretches[state.at];
  const done =
    current?.kind === 'work' && counted ? count(state.done, current.station) : state.done;
  const at = state.at + 1;
  const next = state.stretches[at];
  if (!next) return { ...state, at, until: null, left: null, done, finished: true };
  // From the moment this one ended, so ten rounds don't add up to a few lost seconds.
  const from = state.until !== null && now - state.until < 2000 ? state.until : now;
  const until = next.seconds === null ? null : from + next.seconds * 1000;
  return { ...state, at, until, left: null, done };
}

/** One more station of an AMRAP; the next one is up. */
export function lap(state: ClockState, stations: number): ClockState {
  const current = state.stretches[0];
  if (!current) return state;
  const station = (current.station + 1) % stations;
  const round = station === 0 ? current.round + 1 : current.round;
  return {
    ...state,
    done: count(state.done, current.station),
    stretches: [{ ...current, station, round }],
  };
}

export const pauseClock = (state: ClockState, now: number): ClockState =>
  state.until === null ? state : { ...state, until: null, left: Math.max(0, state.until - now) };

export const resumeClock = (state: ClockState, now: number): ClockState =>
  state.left === null ? state : { ...state, until: now + state.left, left: null };

/**
 * The clock again after the phone closed the app. It waits for the user: whoever comes back is not
 * at the bell yet. A stretch that ended meanwhile starts over; the time of an AMRAP goes on without
 * the app, as on any clock.
 */
export function restoreClock(state: ClockState, amrap: boolean, now: number): ClockState {
  if (state.finished || state.left !== null) return state;
  if (state.at === -1) return { ...state, until: now + LEAD_IN * 1000 };
  if (state.until === null) return state;
  const left = state.until - now;
  if (left > 0) return { ...state, until: null, left };
  if (amrap) return { ...state, at: state.at + 1, until: null, finished: true };
  return { ...state, until: null, left: (state.stretches[state.at]?.seconds ?? 0) * 1000 };
}
