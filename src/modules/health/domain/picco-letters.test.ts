import { healthData } from './health-data';
import { listExercises } from './library-search';
import { cameText, piccoLetter, readPiccoLog, sessionFromPicco } from './picco-letters';
import { pocketWorkout } from './pocket-book';
import { exercise, session, testData } from './test-data';

// Tuesday is for the legs in the usual plan.
const TUESDAY = '2026-12-22';
const library = listExercises([]);
const bells = [8, 12, 16, 20, 24];

const START = 1_798_880_400;
const LOG = [
  '1',
  `W\tuhd6ccchk6jq\t${TUESDAY} strength-legs\t20261222\tstrength-legs\t${START}\t${START + 3000}\tLegs`,
  'E\tkb-goblet-squat\t1\tb\t200\t10\tGoblet squat',
  'S\t80\t10\tw',
  'S\t240\t8\t',
  'S\t240\t7\t',
  'E\tplank\t0\tt\t0\t45\tPlank',
  'S\t0\t45\t',
].join('\n');

it('writes the next workout with last time and the sets to do', () => {
  const before = session('2026-12-15', [
    exercise('kb-goblet-squat', [[20, 10], [20, 9]]), // prettier-ignore
    exercise('bar-row', [[62.5, 8]], { name: 'Barbell\n row', perSide: true }),
  ]);
  const data = testData({ sessions: [{ ...before, kind: 'strength-legs' }] });
  const workout = pocketWorkout(data, TUESDAY, library);
  const [head, plan, ...lines] = piccoLetter(data, workout, ['old1', 'old2'], 60).split('\n');
  expect(head).toBe('1\t60');
  expect(plan?.split('\t').slice(0, 4)).toEqual([
    'P',
    `${TUESDAY} strength-legs`,
    '20261222',
    'strength-legs',
  ]);
  expect(plan?.split('\t')[5]).toBe(data.prefs.bells.map((bell) => bell * 10).join(','));
  expect(lines[0]).toBe('E\tkb-goblet-squat\t1\tb\t200\t9\tGoblet squat');
  expect(lines[1]).toMatch(/^S\t\d+\t\d+\tw?$/);
  expect(lines.slice(-2)).toEqual(['T\told1', 'T\told2']);
});

it('writes only what was taken when there is no workout', () => {
  expect(piccoLetter(healthData(testData()), null, ['a'], -300)).toBe('1\t-300\nT\ta');
});

it('keeps a name on its line and a weight in tenths', () => {
  const data = testData();
  const row = {
    ...exercise('bar-row', [[62.5, 8]], { name: 'Barbell\n\trow', perSide: true }),
    figure: null,
  };
  const workout = {
    date: TUESDAY,
    kind: 'strength-legs',
    title: 'A\tb',
    exercises: [row],
  } as const;
  const lines = piccoLetter(data, { ...workout, exercises: [row] }, [], 0).split('\n');
  expect(lines[1]).toMatch(/\tA b$/);
  expect(lines.slice(2)).toEqual(['E\tbar-row\t1\ts\t0\t0\tBarbell row', 'S\t625\t8\t']);
});

it('reads what was done and makes it a workout like any other', () => {
  const [workout] = readPiccoLog(LOG) ?? [];
  let made = 0;
  const done = workout && sessionFromPicco(workout, () => `row${(made += 1)}`);
  expect(done).toMatchObject({
    id: 'picco-uhd6ccchk6jq',
    date: '2027-01-02',
    kind: 'strength-legs',
    title: 'Legs',
    startedAt: new Date(START * 1000).toISOString(),
    finishedAt: new Date((START + 3000) * 1000).toISOString(),
    finished: true,
  });
  expect(done?.exercises).toEqual([
    {
      id: 'row1',
      exerciseId: 'kb-goblet-squat',
      name: 'Goblet squat',
      perSide: false,
      timed: false,
      weights: 1,
      done: true,
      toFailure: null,
      sets: [
        { kg: 8, reps: 10, done: true, warmup: true },
        { kg: 24, reps: 8, done: true, warmup: false },
        { kg: 24, reps: 7, done: true, warmup: false },
      ],
    },
    expect.objectContaining({ exerciseId: 'plank', timed: true, weights: 0 }),
  ]);
  expect(cameText(done ? [done] : [])).toBe('From your Picco: Legs, 4 sets.');
  expect(cameText(done ? [done, done] : [])).toBe('From your Picco: 2 workouts.');
});

it('refuses another letter and leaves out broken lines', () => {
  expect(readPiccoLog('<html>')).toBeNull();
  expect(readPiccoLog('2\nW')).toBeNull();
  expect(readPiccoLog('1')).toEqual([]);
  const broken = [
    '1',
    'S\t1\t1\t',
    'W\t../x\tp\t1\tk\t5\t6\tT',
    'E\ta\t1\t\t0\t0\tA',
    'S\t10\t5\t',
    `W\tabcdef\tp\t1\tswim-easy\t${START}\t${START}\t`,
    'E\t\t9\t\t0\t0\t',
    'S\t99999\t5\t',
    'S\t100\t0\t',
    'S\t100\t-5\t',
    'S\t100\t12\t',
    'E\tempty\t1\t\t0\t0\tEmpty',
  ].join('\n');
  expect(readPiccoLog(broken)).toMatchObject([
    {
      id: 'abcdef',
      title: 'Strength',
      kind: 'strength-upper',
      exercises: [{ exerciseId: null, name: 'Exercise', weights: 1, sets: [{ kg: 10, reps: 12 }] }],
    },
  ]);
});

it('has the bells of the user', () => {
  const data = testData();
  const own = { ...data, prefs: { ...data.prefs, bells } };
  const letter = piccoLetter(own, pocketWorkout(own, TUESDAY, library), [], 0);
  expect(letter).toContain('\t80,120,160,200,240\t');
});
