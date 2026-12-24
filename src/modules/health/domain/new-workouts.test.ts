import type { HealthParts } from './health-data';
import { listExercises } from './library-search';
import { newWorkoutsPrompt, readNewWorkouts, strengthDays, workoutChanges } from './new-workouts';
import { plannedWorkout, startingExercises, startingSets } from './plan';
import { exercise, session, testData } from './test-data';
import type { PlannedWorkout } from './types';

const library = listExercises([
  {
    id: 'own-1',
    name: 'Ring row',
    equipment: 'other',
    weights: 0,
    perSide: false,
    timed: false,
    muscles: ['lats'],
    looksLike: null,
    archivedAt: null,
  },
]);
const today = '2026-12-22'; // Tuesday, the day for legs
const nextMonday = '2026-12-28';
const legs = (date: string, id = 'kb-swing') =>
  session(date, [exercise(id, [[16, 10], [16, 9]], { name: 'Two-hand swing' })], { kind: 'strength-legs', startedAt: `${date}T06:00:00.000Z` }); // prettier-ignore
const data = (parts: Partial<HealthParts> = {}) =>
  testData({ sessions: [legs('2026-12-08'), legs('2026-12-15')], ...parts });
const days = strengthDays(data(), nextMonday);
const bells = [8, 12, 16, 24];
const read = (answer: string) => readNewWorkouts(answer, days, library, bells);
const answer = (exercises: object[], kind = 'strength-legs') =>
  JSON.stringify({ why: 'More squats.', workouts: [{ kind, exercises }] });

describe('the question', () => {
  const prompt = newWorkoutsPrompt({
    data: data(),
    startsOn: nextMonday,
    today,
    wish: 'Dosadio mi je swing',
    library,
  });

  it('has the wish, the week, what is done now, the bells and every exercise', () => {
    expect(prompt).toContain('Dosadio mi je swing');
    expect(prompt).toContain('Tue: Legs [strength-legs], then sauna');
    expect(prompt).toContain('Fri: Run 25–30 min');
    expect(prompt).toContain('strength-legs (Legs): kb-swing (last time 10/9 with 16 kg)');
    expect(prompt).toContain('Two-hand swing x2');
    expect(prompt).toContain('8, 12, 16, 20, 24, 28, 32 kg');
    for (const { id } of library) expect(prompt).toContain(`${id} | `);
  });

  it('shows an answer that the app itself can read', () => {
    const example = prompt.slice(prompt.indexOf('```json'));
    expect(JSON.parse(example.replace(/```(json)?/g, ''))).toMatchObject({
      workouts: days.map(({ kind }) => ({ kind })),
    });
  });

  it('asks for something when nothing was written', () => {
    const empty = newWorkoutsPrompt({
      data: data(),
      startsOn: nextMonday,
      today,
      wish: ' ',
      library,
    });
    expect(empty).toContain('I am bored');
  });
});

describe('the answer', () => {
  const squat = { id: 'kb-goblet-squat', sets: 3, reps: 8, kg: 24 };

  it('is read as it was asked for', () => {
    expect(read(answer([squat]))).toEqual({
      ok: true,
      why: 'More squats.',
      workouts: [
        {
          kind: 'strength-legs',
          exercises: [{ exerciseId: 'kb-goblet-squat', sets: 3, reps: 8, kg: 24 }],
        },
      ],
      unknown: [],
      untouched: ['Upper body', 'Shoulders, arms, core'],
    });
  });

  it('is found between words, in a code block, with curly quotes and a comma too many', () => {
    const curly = answer([squat])
      .replace(/"/g, '”')
      .replace(/\]\}\]/, ',]}]');
    for (const text of [
      `Here you go:\n\`\`\`json\n${answer([squat])}\n\`\`\`\nHave fun!`,
      `Evo: ${curly}`,
    ]) {
      expect(read(text)).toMatchObject({ ok: true, workouts: [{ kind: 'strength-legs' }] });
    }
  });

  it('keeps numbers sane and weights to the bells there are', () => {
    const result = read(
      answer([
        { ...squat, sets: 40, reps: '8-10', kg: 18 },
        { id: 'kb-swing', kg: null },
        { id: 'own-1', sets: 3, reps: 12, kg: 10 },
      ]),
    );
    expect(result).toMatchObject({
      workouts: [
        {
          exercises: [
            { sets: 8, reps: 8, kg: 16 },
            { sets: 3, reps: 10, kg: null },
            { exerciseId: 'own-1', kg: null },
          ],
        },
      ],
    });
  });

  it('takes a name for an id, says what is not in Hive, and drops doubles', () => {
    const result = read(answer([squat, squat, { name: 'Two-hand swing' }, { id: 'kb-made-up' }]));
    expect(result).toMatchObject({ unknown: ['kb-made-up'] });
    expect(result.ok && result.workouts[0]?.exercises.map((entry) => entry.exerciseId)).toEqual([
      'kb-goblet-squat',
      'kb-swing',
    ]);
  });

  it('says what is wrong when nothing can be used', () => {
    expect(read('Sure, I can help!')).toMatchObject({
      message: expect.stringContaining('no work'),
    });
    expect(read(answer([squat]).slice(0, 60))).toMatchObject({
      message: expect.stringContaining('not whole'),
    });
    expect(read(answer([{ id: 'nope' }]))).toMatchObject({
      message: expect.stringContaining('None of the exercises'),
    });
    expect(read(answer([squat], 'run'))).toMatchObject({ ok: false });
    expect(read('{"workouts": "none"}')).toMatchObject({ ok: false });
  });
});

describe('the new workouts', () => {
  const planned = (more: Partial<PlannedWorkout> = {}): PlannedWorkout => ({
    startsOn: today,
    kind: 'strength-legs',
    savedAt: `${today}T12:00:00.000Z`,
    exercises: [{ exerciseId: 'kb-goblet-squat', sets: 4, reps: 6, kg: null }],
    ...more,
  });

  it('show what is new and what goes out', () => {
    const [change] = workoutChanges({ data: data(), startsOn: nextMonday, library }, [
      {
        kind: 'strength-legs',
        exercises: [{ exerciseId: 'kb-goblet-squat', sets: 3, reps: 8, kg: 24 }],
      },
    ]);
    expect(change).toMatchObject({
      title: 'Legs',
      exercises: [{ amount: '3 × 8, 24 kg', isNew: true }],
      out: ['Two-hand swing'],
    });
  });

  it('hold from their day until such a workout is logged after them', () => {
    const next = planned({ startsOn: nextMonday });
    const before = data({ workouts: [next] });
    expect(startingExercises(before, today, 'strength-legs')).toEqual(['kb-swing']);
    expect(startingExercises(before, '2026-12-29', 'strength-legs')).toEqual(['kb-goblet-squat']);
    expect(plannedWorkout(before, '2026-12-29', 'strength-upper')).toBeNull();

    const after = data({ workouts: [next], sessions: [legs('2026-12-29', 'kb-deadlift')] });
    expect(startingExercises(after, '2027-01-05', 'strength-legs')).toEqual(['kb-deadlift']);
  });

  it('are not taken for done by the workout of the same morning', () => {
    const morning = data({ workouts: [planned()], sessions: [legs(today)] });
    expect(startingExercises(morning, '2026-12-29', 'strength-legs')).toEqual(['kb-goblet-squat']);
  });

  it('are not taken for done by a ready workout against the clock', () => {
    const ready = session('2026-12-28', [exercise('kb-swing', [[24, 10]])], {
      title: 'Simple swings',
      startedAt: '2026-12-28T08:00:00.000Z',
    });
    const next = planned({ startsOn: nextMonday });
    const after = data({ workouts: [next], sessions: [ready] });
    expect(startingExercises(after, '2026-12-29', 'strength-legs')).toEqual(['kb-goblet-squat']);

    const trained = data({
      workouts: [next],
      sessions: [legs('2026-12-29', 'kb-deadlift'), { ...ready, date: '2026-12-31' }],
    });
    expect(startingExercises(trained, '2027-01-05', 'strength-legs')).toEqual(['kb-deadlift']);
  });

  it('the latest ones win', () => {
    const later = planned({
      startsOn: nextMonday,
      exercises: [{ exerciseId: 'kb-deadlift', sets: 3, reps: 8, kg: 24 }],
    });
    const both = data({ workouts: [later, planned()] });
    expect(startingExercises(both, '2026-12-29', 'strength-legs')).toEqual(['kb-deadlift']);
    expect(startingExercises(both, '2026-12-23', 'strength-legs')).toEqual(['kb-goblet-squat']);
  });

  it('give the sets and reps; the weight is theirs, or from what was lifted before', () => {
    const swing = {
      exerciseId: 'kb-swing',
      name: 'Two-hand swing',
      perSide: false,
      timed: false,
      weights: 1,
    };
    const at = { id: 'x', date: nextMonday };
    const work = (kg: number | null, deload = false) =>
      startingSets(data(), at, swing, deload, { exerciseId: 'kb-swing', sets: 4, reps: 6, kg })
        .filter((set) => !set.warmup)
        .map((set) => [set.kg, set.reps]);
    expect(work(24)).toEqual(Array(4).fill([24, 6]));
    expect(work(null)[0]?.[0]).toBeGreaterThanOrEqual(16);
    expect(work(24, true)[0]).toEqual([16, 6]);
  });
});
