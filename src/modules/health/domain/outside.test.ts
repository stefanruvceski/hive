import { chatMessage, cleanAnswer, coachSections, dayPrompt, weekPrompt } from './coach';
import { garminExercise } from './garmin-exercises';
import { mergeSets, mergeSummary, strengthActivityId } from './garmin-sets';
import { garminWorkout } from './garmin-workout';
import { minutesInWorkouts, parseIntensity } from './intensity-parse';
import { parseActivities, parseIntervals, parseRoute, parseWellness } from './intervals-parse';
import { NotAnOldBackupError, readOldBackup } from './old-backup';
import {
  defaultPlan,
  exerciseInfo,
  isSamePlan,
  programs,
  shiftPlan,
  startingExercises,
  startingSets,
  swapDays,
} from './plan';
import { activity, exercise, night, session, testData, wellness } from './test-data';
import { catalogExercises } from '../exercises/catalog';
import { bellFor, findReady, readyMinutes, readyWorkouts, stretchesOf } from '../exercises/ready';

describe('the plan', () => {
  it('swaps and shifts days, and each keeps its own time', () => {
    const swapped = swapDays(defaultPlan, 3, 6);
    expect(swapped[2]).toMatchObject({ weekday: 3, kind: 'swim-intense', time: '06:00' });
    expect(swapped[5]).toMatchObject({ weekday: 6, kind: 'walk', time: '12:00' });
    expect(shiftPlan(defaultPlan, 1)[0]?.kind).toBe('strength-shoulders');
    expect(isSamePlan(shiftPlan(shiftPlan(defaultPlan, 1), -1), defaultPlan)).toBe(true);
  });

  it('only uses exercises that exist', () => {
    for (const id of Object.values(programs).flat()) expect(exerciseInfo(id)).not.toBeNull();
    for (const { exerciseId } of readyWorkouts.flatMap((workout) => workout.stations)) {
      expect(exerciseInfo(exerciseId)).not.toBeNull();
    }
  });

  it('starts from the last workout, lighter in a lighter week', () => {
    const last = session('2026-12-15', [exercise('kb-swing', [[24, 8], [24, 7], [24, 6]])]); // prettier-ignore
    const data = testData({ sessions: [last] });
    const now = { id: 'new', date: '2026-12-22' };
    const swing = exerciseInfo('kb-swing');
    if (!swing) throw new Error('missing');
    const work = (deload: boolean) =>
      startingSets(data, now, swing, deload).filter((set) => !set.warmup);
    expect(work(false)).toHaveLength(3);
    // Six reps last time: the same bell, one more.
    expect(work(false)[0]).toMatchObject({ kg: 24, reps: 7, done: false });
    expect(work(true)[0]?.kg).toBe(16);
    expect(startingExercises(data, '2026-12-22', 'strength-legs')).toEqual(['kb-swing']);
    expect(startingExercises(data, '2026-12-22', 'strength-upper')).toEqual(
      programs['strength-upper'],
    );
  });
});

describe('Garmin', () => {
  it('has a category for every exercise', () => {
    const unknown = catalogExercises.filter(
      ({ id, name }) => garminExercise({ exerciseId: id, name }).category === 'UNKNOWN',
    );
    expect(unknown.map(({ id }) => id)).toEqual([]);
  });

  it.each([
    ['kb-swing', 'HIP_SWING', 'SINGLE_ARM_KETTLEBELL_SWING'],
    ['kb-goblet-squat', 'SQUAT', 'GOBLET_SQUAT'],
    ['kb-split-squat-bulgarian', 'LUNGE', 'DUMBBELL_BULGARIAN_SPLIT_SQUAT'],
    ['kb-row', 'ROW', 'ONE_ARM_BENT_OVER_ROW'],
    ['kb-press', 'SHOULDER_PRESS', 'SINGLE_ARM_DUMBBELL_SHOULDER_PRESS'],
    ['kb-floor-press-close', 'BENCH_PRESS', 'CLOSE_GRIP_BARBELL_BENCH_PRESS'],
    ['kb-turkish-get-up', 'CORE', 'TURKISH_GET_UP'],
    ['kb-carry-farmer', 'CARRY', 'FARMERS_WALK'],
    ['kb-clean-press', 'OLYMPIC_LIFT', null],
    ['kb-rdl-single-leg', 'DEADLIFT', null],
  ])('calls %s %s', (id, category, name) => {
    const known = exerciseInfo(id);
    expect(garminExercise({ exerciseId: id, name: known?.name ?? '' })).toEqual({ category, name });
  });

  const active = (duration: number) => ({ setType: 'ACTIVE', duration, startTime: 't', wkt: 1 });
  const rest = { setType: 'REST', duration: 90 };
  const mine = session('2026-12-22', [
    exercise('kb-goblet-squat', [[24, 10], [24, 9]]), // prettier-ignore
    exercise('kb-push-up', [[16, 12]]),
    exercise('kb-carry-farmer', [[24, 40]], { timed: true, weights: 2 }),
  ]);

  it('puts the phone’s sets into the watch’s, in order, with its timing', () => {
    const watch = { activityId: 7, exerciseSets: [active(30), rest, active(28), rest, active(40), rest, active(41)] }; // prettier-ignore
    const merged = mergeSets(watch, 7, mine);
    expect(merged).toMatchObject({ phone: 4, watch: 4, paired: 4, workSeconds: 139, restSeconds: 270, rests: 3 }); // prettier-ignore
    expect(merged.body.exerciseSets[0]).toEqual({
      ...active(30),
      repetitionCount: 10,
      weight: 24_000,
      exercises: [{ category: 'SQUAT', name: 'GOBLET_SQUAT', probability: 100 }],
    });
    expect(merged.body.exerciseSets[1]).toBe(rest);
    // Bells as handles add no load; a carry keeps the watch's time instead of reps.
    expect(merged.body.exerciseSets[4]).toMatchObject({ repetitionCount: 12, weight: 0 });
    expect(merged.body.exerciseSets[6]).not.toHaveProperty('repetitionCount');
    expect(mergeSummary(merged)).toContain('All 4 sets copied');
  });

  it('drops extra watch sets, adds missing ones, and can leave names out', () => {
    const many = mergeSets({ exerciseSets: Array.from({ length: 6 }, () => active(20)) }, 7, mine);
    expect(many.body).toMatchObject({ activityId: 7 });
    expect(many.body.exerciseSets).toHaveLength(4);
    expect(mergeSummary(many)).toContain('had 2 more');
    const few = mergeSets({ exerciseSets: [active(20)] }, 7, mine, 'none');
    expect(few.body.exerciseSets).toHaveLength(4);
    expect(few.body.exerciseSets[0]).toMatchObject({ exercises: [{ name: null }] });
    expect(mergeSummary(few)).toContain('3 of them without');
    expect(mergeSets({ exerciseSets: null }, 7, mine).paired).toBe(0);
  });

  it('gives the same when copied twice, also the times', () => {
    const first = mergeSets({ exerciseSets: [active(20), rest] }, 7, mine);
    const again = mergeSets(first.body, 7, mine);
    expect(again.body).toEqual(first.body);
    expect([again.workSeconds, again.restSeconds]).toEqual([20, 90]);
  });

  it('copies only what was ticked', () => {
    const [first] = mine.exercises;
    if (!first) throw new Error('missing');
    const half = { ...first, sets: first.sets.map((set, i) => ({ ...set, done: i === 0 })) };
    expect(mergeSets({}, 7, { ...mine, exercises: [half] }).phone).toBe(1);
  });

  it('finds the day’s last strength activity', () => {
    const type = (typeKey: string) => ({ activityType: { typeKey } });
    const list = [
      { activityId: 1, startTimeLocal: '2026-12-22 06:00:00', ...type('strength_training') },
      { activityId: 2, startTimeLocal: '2026-12-22 18:00:00', ...type('strength_training') },
      { activityId: 3, startTimeLocal: '2026-12-22 20:00:00', ...type('running') },
    ];
    expect(strengthActivityId(list)).toBe(2);
    expect(strengthActivityId([list[2]])).toBeNull();
    expect(strengthActivityId({ error: 'x' })).toBeNull();
  });

  it('writes a planned workout for the watch', () => {
    const plan = { ...mine, saunaMinutes: 20 };
    const steps = JSON.stringify(garminWorkout(plan, 90));
    expect(steps).toContain('"numberOfIterations"'.replace('"numberOfIterations"', 'stepOrder'));
    const text = steps.match(/"stepOrder":(\d+)/g)?.map((entry) => Number(entry.slice(12)));
    expect(text).toEqual([...(text ?? [])].sort((a, b) => a - b));
    expect(new Set(text).size).toBe(text?.length);
    expect(steps).toContain('Sauna 20 min');
  });

  it('reads intensity minutes', () => {
    const list = [
      { startTimeLocal: '2026-12-22 06:00:00', moderateIntensityMinutes: 10, vigorousIntensityMinutes: 20 }, // prettier-ignore
      { startTimeLocal: '2026-12-22 18:00:00', movingDuration: 600 },
    ];
    const inWorkouts = minutesInWorkouts(list).get('2026-12-22') ?? 0;
    expect(inWorkouts).toBe(40);
    expect(parseIntensity('2026-12-22', { moderateIntensityMinutes: 55 }, inWorkouts)).toEqual({
      date: '2026-12-22',
      moderate: 55,
      vigorous: 0,
      inWorkouts: 40,
    });
    expect(parseIntensity('2026-12-22', {}, 0)).toBeNull();
  });
});

describe('intervals.icu', () => {
  const run = {
    id: 'i1',
    start_date_local: '2026-12-25T06:04:10',
    type: 'Run',
    name: 'Morning Run',
    moving_time: 1700,
    elapsed_time: 1720,
    distance: 5010.2,
    average_heartrate: 148,
    icu_hr_zone_times: [10, 20],
    calories: 'many',
  };

  it('keeps a workout even when one of its fields is odd', () => {
    const found = parseActivities([
      run,
      { id: 's', source: 'STRAVA', start_date_local: '2026-12-25T06:00:00', type: 'Run' },
      { id: 'no-type', start_date_local: '2026-12-25' },
      'junk',
    ]);
    const activities = found?.activities ?? [];
    expect(found?.fromStrava).toBe(1);
    expect(activities).toHaveLength(1);
    expect(activities[0]).toMatchObject({ date: '2026-12-25', time: '06:04', seconds: 1700 });
    expect(activities[0]?.details).toEqual({ zoneSeconds: [10, 20] });
    // Not "no workouts": a sync would take the stored ones away.
    expect(parseActivities({ error: 1 })).toBeNull();
    expect(parseActivities([])?.activities).toEqual([]);
  });

  it('reads recovery and weight apart', () => {
    const { wellness: days, weights } = parseWellness([
      { id: '2026-12-25', hrv: 61, sleepSecs: 27_000 },
      { id: '2026-12-24', weight: 81.4 },
      { id: 'x', hrv: 1 },
    ]);
    expect(days.map((day) => day.date)).toEqual(['2026-12-25']);
    expect(weights).toEqual([{ date: '2026-12-24', kg: 81.4, source: 'watch' }]);
  });

  it('reads reps and the route', () => {
    expect(parseIntervals({ icu_intervals: [{ type: 'WORK', distance: 50, moving_time: 45 }] }))
      .toHaveLength(1); // prettier-ignore
    expect(parseIntervals(null)).toEqual([]);
    const stream = { type: 'latlng', data: [44.8, 0, null, 44.9], data2: [20.4, 0, 1, 20.5] };
    expect(parseRoute([stream])).toEqual([{ lat: 44.8, lng: 20.4 }, { lat: 44.9, lng: 20.5 }]); // prettier-ignore
    expect(parseRoute([])).toBeNull();
    const long = Array.from({ length: 5000 }, (_, index) => 44 + index / 10_000);
    expect(parseRoute([{ type: 'latlng', data: long, data2: long }], 800)?.length).toBeLessThan(
      802,
    );
  });
});

describe('the backup of the first app', () => {
  const file = JSON.stringify({
    settings: {
      targets: { runHrHigh: 150, weightGoalKg: 78 },
      weeklyGoals: [{ kind: 'WEIGH_INS', amount: 3 }, { kind: 'NOPE', amount: 1 }], // prettier-ignore
      warmups: false,
      plan: defaultPlan.map(({ weekday, title }) => ({ dow: weekday, kind: 'RUN', title })),
    },
    activities: [{ id: 'a', start_date_local: '2026-06-01T06:00:00', type: 'Swim', distance: 2000, moving_time: 2700 }], // prettier-ignore
    strength: [
      {
        id: '1',
        date: '2026-06-02',
        kind: 'STRENGTH_LEGS',
        exercises: [
          { name: 'Kettlebell swing', weightKg: 24, sets: 2, reps: 8 },
          { name: 'Leg press', setList: [{ kg: 80, reps: 10, done: true }] },
          { name: 'Single-arm row', dbId: 'KB_Single_Arm_Row' },
        ],
        sauna: true,
        saunaMinutes: 20,
        garminSyncedAt: '2026-06-02T08:00:00Z',
      },
      { id: '2', date: 'nonsense', kind: 'RUN' },
    ],
    weights: [{ date: '2026-06-01', kg: 82 }, { date: '2026-06-02', kg: 81.5, source: 'Garmin' }], // prettier-ignore
    wellness: [{ id: '2026-06-01', hrv: 60 }],
    sleep: [{ date: '2026-06-02', start: 100, end: 900, stages: [{ start: 100, end: 900, kind: 'DEEP' }] }], // prettier-ignore
    intensity: [{ date: '2026-06-01', moderate: 5, vigorous: 1, inWorkouts: 0 }],
    manualDone: ['2026-06-03'],
    deloadWeeks: ['2026-06-08'],
    coach: { '2026-06-01': 'Went well: all' },
  });

  it('brings everything over and finds the exercises', () => {
    const old = readOldBackup(file);
    expect(old.prefs).toMatchObject({
      targets: { runHrHigh: 150, runHrLow: 140, weightGoalKg: 78 },
      goals: [{ kind: 'weigh-ins', amount: 3 }],
      warmups: false,
    });
    expect(old.plans.get('default')).toHaveLength(7);
    expect(old.sessions).toHaveLength(1);
    const [legs] = old.sessions;
    expect(legs).toMatchObject({ id: 'old-1', kind: 'strength-legs', saunaMinutes: 20 });
    expect(legs?.exercises.map((entry) => entry.exerciseId)).toEqual(['kb-swing', null, 'kb-row']);
    expect(legs?.exercises[0]?.sets).toHaveLength(2);
    expect(legs?.exercises[2]?.perSide).toBe(true);
    expect(old.weights.map((weight) => weight.source)).toEqual(['manual', 'watch']);
    expect(old.nights[0]?.stages[0]?.kind).toBe('deep');
    expect(old).toMatchObject({ doneByHand: ['2026-06-03'], deloadWeeks: ['2026-06-08'] });
    expect(old.coach).toHaveLength(1);
  });

  it('refuses anything else', () => {
    for (const other of ['not json', '[]', '{}', '{"settings":{}}', '{"tables":{},"weights":[]}']) {
      expect(() => readOldBackup(other)).toThrow(NotAnOldBackupError);
    }
  });
});

describe('ready workouts', () => {
  it('fill the clock', () => {
    const emom = findReady('swing-goblet');
    const tabata = findReady('swing-tabata');
    const complex = findReady('armor');
    if (!emom || !tabata || !complex) throw new Error('missing');
    expect(stretchesOf(emom)).toHaveLength(16);
    expect(stretchesOf(emom)[3]).toMatchObject({ station: 1, round: 1, seconds: 60 });
    // Eight times twenty seconds with seven rests: no rest after the last one.
    expect(stretchesOf(tabata).reduce((sum, s) => sum + (s.seconds ?? 0), 0)).toBe(230);
    expect(stretchesOf(complex).filter((s) => s.kind === 'rest')).toHaveLength(9);
    for (const workout of readyWorkouts) expect(readyMinutes(workout)).toBeGreaterThan(2);
  });

  it('suggest a bell the user has', () => {
    expect(bellFor('light', [8, 12, 16, 20, 24, 28, 32])).toBe(12);
    expect(bellFor('medium', [8, 12, 16, 20, 24, 28, 32])).toBe(16);
    expect(bellFor('heavy', [8, 12, 16, 20, 24, 28, 32])).toBe(24);
    expect(bellFor('heavy', [16])).toBe(16);
  });
});

describe('the coach', () => {
  const today = '2026-12-23';
  const data = testData({
    activities: [activity('2026-12-21', 'Swim', { meters: 2000, seconds: 2700, averageHr: 125 })],
    sessions: [session('2026-12-22', [exercise('kb-swing', [[24, 10]])], { saunaMinutes: 15 })],
    wellness: [wellness(today, { hrv: 61, restingHr: 48, sleepSeconds: 27_000 })],
    nights: [night(today, [['light', 300], ['deep', 90], ['rem', 90]])], // prettier-ignore
  });

  it('gets the real numbers', () => {
    const day = dayPrompt(data, today);
    expect(day).toContain('Plan: Rest + walk at 06:00');
    expect(day).toContain('kb-swing 24 kg x 10; sauna 15 min');
    expect(day).toContain('slept 8h 0m');
    const week = weekPrompt(data, '2026-12-21', today);
    expect(week).toContain('Done 2 of 6 planned workouts');
    expect(week).toContain("Next week's plan: Mon Easy swim 2 km 06:00");
    expect(chatMessage('week', week)).toContain('My data:');
  });

  it('is kept without markdown, in sections', () => {
    const answer = '## Went well:\n- **Swim** was easy\n\n\n\nChange:\n* Sleep more\nToday: rest';
    const text = cleanAnswer(answer);
    expect(text).toBe('Went well:\n• Swim was easy\n\nChange:\n• Sleep more\nToday: rest');
    expect(coachSections(text ?? '')).toEqual([
      { title: 'Went well', lines: ['Swim was easy'] },
      { title: 'Change', lines: ['Sleep more'] },
      { title: 'Today', lines: ['rest'] },
    ]);
    expect(cleanAnswer('  \n ')).toBeNull();
  });
});
