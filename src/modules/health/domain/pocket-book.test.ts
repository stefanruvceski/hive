import { type ListedExercise, listExercises } from './library-search';
import {
  exercisePage,
  figureKg,
  nextPocketWorkout,
  pocketTitle,
  pocketWorkout,
  titlePage,
  turnPage,
  workText,
} from './pocket-book';
import { activity, exercise, session, testData } from './test-data';

// Tuesday is for the legs in the usual plan, Wednesday is for rest, Thursday for the upper body.
const TUESDAY = '2026-12-22';
const WEDNESDAY = '2026-12-23';
const library = listExercises([]);
const own: ListedExercise = {
  id: 'own-1',
  name: 'Sled <push>',
  equipment: 'other',
  weights: 0,
  perSide: false,
  timed: true,
  main: [],
  helping: [],
  level: 1,
  looksLike: null,
  own: true,
};

it('starts with what the plan would start with', () => {
  const workout = pocketWorkout(testData(), TUESDAY, library);
  expect(workout).toMatchObject({ date: TUESDAY, title: 'Legs' });
  expect(workout?.exercises[0]).toMatchObject({ name: 'Goblet squat', figure: 'kb-goblet-squat' });
  expect(workout && pocketTitle(workout)).toMatch(/^Legs, .*22/);
});

it('goes on with what is left of the workout going on', () => {
  const push = exercise('own-1', [[0, 40]], { name: own.name, timed: true, done: false });
  const left = { ...push, sets: push.sets.map((set) => ({ ...set, done: false })) };
  const going = session(TUESDAY, [exercise('kb-goblet-squat', [[24, 10]]), left], {
    finished: false,
    title: 'My legs',
  });
  const workout = pocketWorkout(testData({ sessions: [going] }), TUESDAY, [own, ...library]);
  expect(workout).toMatchObject({
    title: 'My legs',
    exercises: [{ name: own.name, figure: null }],
  });
  expect(workout?.exercises).toHaveLength(1);
});

it('leaves out the sets that are ticked off already', () => {
  const swing = exercise('kb-swing', [[16, 10], [16, 10], [16, 8]], { done: false }); // prettier-ignore
  const sets = swing.sets.map((set, index) => ({ ...set, done: index < 2 }));
  const warmedUp = exercise('kb-row', [[8, 5], [16, 8]], { done: false }); // prettier-ignore
  const onlyWarmup = warmedUp.sets.map((set, index) => ({
    ...set,
    done: index === 1,
    warmup: index === 0,
  }));
  const going = session(
    TUESDAY,
    [
      { ...swing, sets },
      { ...warmedUp, sets: onlyWarmup },
    ],
    { finished: false },
  );
  const workout = nextPocketWorkout(testData({ sessions: [going] }), TUESDAY, library, TUESDAY);
  expect(workout?.exercises.map(({ name, sets: left }) => [name, left.length])).toEqual([
    ['kb-swing', 1],
  ]);
});

it('looks ahead to the next strength day', () => {
  expect(pocketWorkout(testData(), WEDNESDAY, library)).toBeNull();
  expect(nextPocketWorkout(testData(), WEDNESDAY, library, TUESDAY)?.date).toBe('2026-12-24');
  // Today's is done: the next one counts.
  const done = session(TUESDAY, [exercise('kb-goblet-squat', [[24, 10]])]);
  const after = nextPocketWorkout(testData({ sessions: [done] }), TUESDAY, library, TUESDAY);
  expect(after?.date).toBe('2026-12-24');
  // So does one that was checked off by hand, and one that only the watch knows.
  const byHand = testData({ doneByHand: new Set([TUESDAY]) });
  const watched = testData({ activities: [activity(TUESDAY, 'WeightTraining')] });
  for (const data of [byHand, watched]) {
    expect(nextPocketWorkout(data, TUESDAY, library, TUESDAY)?.date).toBe('2026-12-24');
  }
  expect(nextPocketWorkout(testData({ plan: [] }), TUESDAY, library, TUESDAY)).toBeNull();
});

describe('its pages', () => {
  const { id: _id, ...squat } = exercise('kb-goblet-squat', [[24, 10], [24, 8]], { name: 'Squat' }); // prettier-ignore
  const first = {
    ...squat,
    perSide: true,
    figure: 'kb-goblet-squat',
    sets: [{ kg: 12, reps: 5, done: false, warmup: true }, ...squat.sets],
  };
  const { id: _other, ...push } = exercise('own-1', [[0, 40]], { name: own.name, timed: true });
  const second = { ...push, figure: null };

  it('say what to lift, and how', () => {
    expect(workText(first)).toBe('24 kg × 10, 8, each side');
    const page = exercisePage(first, ['Sit between the knees.']);
    expect(page).toContain('<h1>Squat</h1>');
    expect(page).toContain('Warm up: 12 kg × 5');
    expect(page).toContain('<li>Sit between the knees.</li>');
    expect(page).toContain('Hold the page button');
    expect([figureKg(first), figureKg(second)]).toEqual([24, 16]);
  });

  it('count the sets off and lead to the next one, with names as text', () => {
    expect(turnPage(first, second)).toContain('<p>2.  24 kg × 8</p>');
    expect(turnPage(first, second)).toContain('Next: Sled &lt;push&gt;');
    expect(turnPage(second, undefined)).toContain('That was all of it');
    expect(exercisePage(second, [])).not.toContain('Hold the page button');
    const cover = titlePage({ date: TUESDAY, title: 'Legs & more', exercises: [first, second] });
    expect(cover).toContain('<h1>Legs &amp; more</h1>');
    expect(cover).toContain('Sled &lt;push&gt;');
  });
});
