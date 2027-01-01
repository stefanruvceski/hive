import { baseLines, bestLifts, figurineName } from './figurine';
import { listExercises } from './library-search';
import { exercise, session, testData } from './test-data';

const library = listExercises([]);
const lifts = (sessions: Parameters<typeof session>[]) =>
  bestLifts(testData({ sessions: sessions.map((one) => session(...one)) }), library);

it('takes the heaviest set of each exercise, on the day it was done first', () => {
  const found = lifts([
    ['2026-11-10', [exercise('kb-goblet-squat', [[24, 10]]), exercise('kb-row', [[16, 8]])]],
    ['2026-11-12', [exercise('kb-goblet-squat', [[32, 5], [24, 12]])]], // prettier-ignore
    ['2026-11-20', [exercise('kb-goblet-squat', [[32, 5]])]],
  ]);
  expect(found).toMatchObject([
    { exerciseId: 'kb-goblet-squat', kg: 32, reps: 5, date: '2026-11-12' },
    { exerciseId: 'kb-row', kg: 16, date: '2026-11-10' },
  ]);
  expect(found[0] && baseLines(found[0])).toEqual(['32 kg', '12 Nov 2026']);
  expect(found[0] && figurineName(found[0])).toBe('Goblet squat 32 kg');
});

it('counts both hands, and says what was done without a weight', () => {
  const found = lifts([
    [
      '2026-11-10',
      [
        exercise('kb-goblet-squat', [[24, 10]]),
        exercise('kb-press-double', [[16, 6]], { weights: 2 }),
        exercise('bw-push-up', [[0, 31]]),
        exercise('bw-plank', [[0, 90]], { timed: true }),
      ],
    ],
  ]);
  expect(found.map((lift) => baseLines(lift)[0])).toEqual([
    '2 × 16 kg',
    '24 kg',
    '31 reps',
    '90 s',
  ]);
});

it('leaves out what has no movement, was only a warm-up, or is going on', () => {
  const warmup = exercise('kb-row', [[40, 5]]);
  expect(
    lifts([
      [
        '2026-11-10',
        [
          exercise('gone', [[50, 5]], { name: 'Sled' }),
          { ...warmup, sets: warmup.sets.map((set) => ({ ...set, warmup: true })) },
        ],
      ],
      ['2026-11-11', [exercise('kb-swing', [[40, 5]], { done: false })], { finished: false }],
    ]),
  ).toEqual([]);
});
