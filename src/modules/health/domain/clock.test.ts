import { type ClockState, nextStretch, pauseClock, restoreClock, startClock } from './clock';
import { type ReadyWorkout, readyWorkouts } from '../exercises/ready';

const of = (style: ReadyWorkout['style']): ReadyWorkout => {
  const workout = readyWorkouts.find((one) => one.style === style);
  if (!workout) throw new Error(style);
  return workout;
};
const NOW = 1_000_000;
/** In its first stretch, ten seconds in. */
const going = (style: ReadyWorkout['style']): ClockState =>
  nextStretch(startClock(of(style), NOW - 15_000), NOW - 10_000);

describe('restoreClock', () => {
  it('waits, with what was left, for the user to be back at the bell', () => {
    const state = going('intervals');
    const back = restoreClock(state, false, NOW);
    expect(back).toMatchObject({ at: 0, until: null, left: (state.until ?? 0) - NOW });
  });

  it('starts a stretch over that ended while the app was closed, and counts nothing for it', () => {
    const state = going('intervals');
    const back = restoreClock(state, false, NOW + 3_600_000);
    expect(back).toMatchObject({ at: 0, until: null, finished: false });
    expect(back.left).toBe((state.stretches[0]?.seconds ?? 0) * 1000);
    expect(back.done).toEqual(state.done);
  });

  it('ends an AMRAP whose time ran out meanwhile, with the rounds that were done', () => {
    const state = { ...going('amrap'), done: [2, 1, 1] };
    const back = restoreClock(state, true, NOW + 3_600_000);
    expect(back).toMatchObject({ finished: true, until: null, done: [2, 1, 1] });
  });

  it('leaves a paused, a finished and an untimed clock as they are', () => {
    const paused = pauseClock(going('intervals'), NOW);
    expect(restoreClock(paused, false, NOW + 1000)).toBe(paused);
    const finished = { ...paused, finished: true };
    expect(restoreClock(finished, false, NOW)).toBe(finished);
    const open = going('complex');
    expect(open.until).toBeNull();
    expect(restoreClock(open, false, NOW)).toBe(open);
  });
});
