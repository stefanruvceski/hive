import { analyzeDay, analyzeWeek, verdictFor, weekLines, weeklyTrends } from './analysis';
import { addDays, weekOf } from './days';
import type { HealthData } from './health-data';
import { defaultPlan } from './plan';
import { compareWeeks } from './progress';
import { deloadReason, insights, recoveryOn, restDayToSwap } from './recovery';
import { allClosed, goalsOf, minutesOutside, ringsOn } from './targets';
import { activity, exercise, session, testData, wellness } from './test-data';
import type { Interval } from './types';
import { intenseSwimVerdict, mainSet } from './verdicts';

// 2026-12-21 is a Monday: easy swim, legs, walk, upper body, run, intense swim, shoulders.
const monday = '2026-12-21';
const [, tuesday = '', wednesday = '', , friday = '', saturday = '', sunday = ''] = weekOf(monday);

const verdict = (data: HealthData, date: string, today = date) =>
  verdictFor(data, analyzeDay(data, date, today));

describe('a day', () => {
  it('is done, missed, open, upcoming or rest', () => {
    const data = testData({ activities: [activity(monday, 'Swim', { meters: 2000 })] });
    const status = (date: string, today: string) => analyzeDay(data, date, today).status;
    expect(status(monday, friday)).toBe('done');
    expect(status(tuesday, friday)).toBe('missed');
    expect(status(wednesday, friday)).toBe('rest');
    expect(status(friday, friday)).toBe('open');
    expect(status(saturday, friday)).toBe('upcoming');
  });

  it('counts what is checked off by hand', () => {
    const data = testData({ doneByHand: new Set([friday]) });
    const day = analyzeDay(data, friday, sunday);
    expect(day).toMatchObject({ status: 'done', byHand: true });
    expect(verdictFor(data, day)?.headline).toBe('Done, checked off by you');
  });

  it('does not count an open workout with nothing ticked', () => {
    const empty = session(tuesday, [exercise('kb-swing', [[16, 10]], { done: false })], {
      finished: false,
    });
    expect(analyzeDay(testData({ sessions: [empty] }), tuesday, tuesday).status).toBe('open');
  });

  it('counts every workout of a day, and an empty one hides nothing', () => {
    const early = { startedAt: `${tuesday}T05:00:00Z`, saunaMinutes: 20 };
    const late = { startedAt: `${tuesday}T06:00:00Z` };
    const legs = session(tuesday, [exercise('kb-swing', [[16, 10]])], { id: 'legs', ...early });
    const finisher = session(tuesday, [exercise('kb-row', [[16, 8]])], { id: 'emom', ...late });
    const opened = session(tuesday, [], { id: 'opened', finished: false, ...late });
    const both = analyzeDay(testData({ sessions: [finisher, legs] }), tuesday, tuesday);
    expect(both.sessions.map(({ id }) => id)).toEqual(['legs', 'emom']);
    const again = testData({ sessions: [legs, opened] });
    expect(analyzeDay(again, tuesday, tuesday)).toMatchObject({
      status: 'done',
      session: { id: 'legs' },
    });
    expect(analyzeWeek(again, monday, tuesday).summary.saunas).toBe(1);
  });

  it('judges the easy swim', () => {
    const swim = (more: object) => verdict(testData({ activities: [activity(monday, 'Swim', { meters: 2000, seconds: 2700, elapsedSeconds: 2700, averageHr: 125, ...more })] }), monday); // prettier-ignore
    expect(swim({})).toMatchObject({ level: 'good' });
    expect(swim({})?.lines[0]).toBe('2,00 km in 45:00 · 2:15/100 m');
    expect(swim({ meters: 1500 })).toMatchObject({ level: 'warn' });
    expect(swim({ averageHr: 140 })?.headline).toContain('Too hard');
    expect(swim({ elapsedSeconds: 3000 })?.headline).toBe('Done, but with stops');
  });

  it('judges the run', () => {
    const run = (more: object) => verdict(testData({ activities: [activity(friday, 'Run', { meters: 5000, seconds: 1680, averageHr: 148, ...more })] }), friday); // prettier-ignore
    expect(run({})?.headline).toBe('Moderate effort, nailed it');
    expect(run({ averageHr: 160 })?.tip).toContain('15 s/km, about 5:51/km');
    expect(run({ seconds: 1200 })?.headline).toContain('Shorter');
    expect(run({ averageHr: 130 })?.headline).toContain('Easier');
    expect(run({ seconds: 2400 })?.headline).toContain('Longer');
    expect(run({ averageHr: null })?.headline).toContain('without heart rate');
    const zones = { zoneSeconds: [60, 600, 600, 300, 120], zoneLimits: [120, 140, 155, 170, 190] };
    expect(run({ details: zones })?.lines).toContain('Over 170 bpm for about 2 min');
  });

  it('compares the reps of an intense swim', () => {
    const rep = (meters: number, seconds: number): Interval => ({
      type: 'WORK',
      meters,
      seconds,
      averageHr: null,
      maxHr: null,
    });
    const swim = activity(saturday, 'Swim', { meters: 1500, maxHr: 172 });
    const even = [rep(500, 600), ...[45, 45, 46, 46].map((s) => rep(50, s))];
    expect(mainSet(even)).toHaveLength(4);
    expect(intenseSwimVerdict(swim, even)).toMatchObject({ level: 'good' });
    const fading = [40, 40, 47, 48].map((seconds) => rep(50, seconds));
    expect(intenseSwimVerdict(swim, fading)).toMatchObject({ level: 'warn' });
    expect(intenseSwimVerdict(swim, null).lines[1]).toContain('Open the day');
    const data = testData({ activities: [swim] });
    expect(verdictFor(data, analyzeDay(data, saturday, saturday), even)?.level).toBe('good');
  });

  it('warns about training on a rest day', () => {
    const data = testData({ activities: [activity(wednesday, 'Run')] });
    expect(verdict(data, wednesday, friday)?.level).toBe('warn');
    const walk = testData({ activities: [activity(wednesday, 'Walk', { meters: 4200 })] });
    expect(analyzeDay(walk, wednesday, friday).status).toBe('done');
    expect(verdict(walk, wednesday, friday)?.headline).toBe('Walked 4,20 km');
  });
});

describe('a week', () => {
  const swims = [
    activity(monday, 'Swim', { meters: 2000, seconds: 2700, averageHr: 125 }),
    activity(addDays(monday, -7), 'Swim', { meters: 2000, seconds: 2800, averageHr: 128 }),
  ];
  const legs = session(tuesday, [exercise('kb-swing', [[16, 10]])], { saunaMinutes: 20 });
  const data = testData({ activities: swims, sessions: [legs] });

  it('adds up what was done', () => {
    const week = analyzeWeek(data, monday, friday);
    expect(week.summary).toMatchObject({
      planned: 6,
      done: 2,
      minutes: 45,
      saunas: 1,
      saunasPlanned: 3,
    });
    expect(weekLines(data, week, friday)).toEqual([
      '2 of 6 workouts done, missed Thu',
      'Easy swim 2:15/100 m, 5 s faster',
      'Sauna 1 of 3',
    ]);
  });

  it('compares workouts with last week', () => {
    const [swim] = compareWeeks(data, monday, friday);
    expect(swim?.metrics).toEqual([
      { label: 'Distance', now: '2,00 km', before: '2,00 km', change: 'same', better: null },
      { label: 'Pace /100 m', now: '2:15', before: '2:20', change: '−0:05', better: true },
      { label: 'Avg HR', now: '125 bpm', before: '128 bpm', change: '−3 bpm', better: true },
    ]);
  });

  it('gives one point a week', () => {
    const points = weeklyTrends(data, friday, 3);
    expect(points.map((point) => point.easySwimPace)).toEqual([null, 140, 135]);
    expect(points.at(-1)?.compliance).toBe(67);
  });

  it('reaches weekly targets', () => {
    const goals = goalsOf(data, monday, friday, [
      { kind: 'plan', amount: 1 },
      { kind: 'sauna', amount: 20 },
      { kind: 'swim', amount: 4 },
      { kind: 'rest', amount: 1 },
      { kind: 'workouts', amount: 5 },
      { kind: 'strength', amount: 3 },
      { kind: 'lifted', amount: 100 },
      { kind: 'early', amount: 1 },
      { kind: 'steps', amount: 1 },
      { kind: 'sleep', amount: 1 },
      { kind: 'run', amount: 1 },
      { kind: 'weigh-ins', amount: 1 },
      { kind: 'zone2', amount: 1 },
      { kind: 'intense', amount: 1 },
      { kind: 'minutes', amount: 1 },
    ]);
    expect(goals.map((goal) => goal.current)).toEqual([2, 20, 2, 3, 2, 1, 160, 1, 0, 0, 0, 0, 0, 0, 45]); // prettier-ignore
    expect(goals[0]).toMatchObject({ target: 6, reached: false, label: '2 / 6 workouts' });
    expect(goals[1]?.reached).toBe(true);
  });
});

describe('rings', () => {
  it('measure the day', () => {
    const zones = { zoneSeconds: [0, 1800, 0, 300, 300], calories: 420 };
    const data = testData({
      activities: [activity(friday, 'Run', { meters: 5000, details: zones })],
      wellness: [wellness(friday, { steps: 6412, sleepSeconds: 27_000 })],
      intensity: [{ date: friday, moderate: 50, vigorous: 10, inWorkouts: 30 }],
      weights: [{ date: friday, kg: 80, source: 'manual' }],
    });
    const kinds = ['steps', 'minutes', 'calories', 'plan', 'zone2', 'intense', 'lifted', 'swim', 'run', 'sleep', 'sauna', 'weigh-in'] as const; // prettier-ignore
    const rings = ringsOn(
      data,
      friday,
      friday,
      kinds.map((kind) => ({ kind, amount: 5 })),
    );
    expect(rings.map((ring) => ring.current)).toEqual([6412, 60, 420, 1, 30, 10, 0, 0, 5, 7.5, 0, 1]); // prettier-ignore
    expect(rings[0]?.label).toBe('6.412 / 5 steps');
  });

  it('asks nothing of the plan on a rest day', () => {
    const rings = ringsOn(testData(), wednesday, wednesday, [{ kind: 'plan', amount: 1 }]);
    expect(allClosed(rings)).toBe(true);
    expect(rings[0]?.label).toBe('Rest day');
    expect(allClosed([])).toBe(false);
  });

  it('ignores the few minutes left over after a workout', () => {
    const day = { date: friday, moderate: 30, vigorous: 5, inWorkouts: 28 };
    expect(minutesOutside(day)).toBe(0);
    expect(minutesOutside({ ...day, moderate: 45 })).toBe(22);
    expect(minutesOutside(undefined)).toBe(0);
  });
});

describe('recovery', () => {
  const days = Array.from({ length: 7 }, (_, index) =>
    wellness(addDays(friday, index - 7), { hrv: 60, restingHr: 48, sleepSeconds: 27_000 }),
  );
  const on = (more: object) =>
    recoveryOn(testData({ wellness: [...days, wellness(friday, more)] }), friday);

  it('reads the night against the week before', () => {
    expect(on({ hrv: 60, sleepSeconds: 27_000 })?.readiness).toBe('good');
    expect(on({ hrv: 50 })?.reason).toBe('HRV is 16% below your usual. Keep today easy.');
    expect(on({ sleepSeconds: 5 * 3600 })?.readiness).toBe('low');
    expect(on({ restingHr: 54 })?.readiness).toBe('low');
    expect(on({ hrv: 55, sleepSeconds: 24_000 })?.readiness).toBe('normal');
    expect(on({ steps: 5000 })).toBeNull();
  });

  it('finds the next rest day to swap with', () => {
    expect(restDayToSwap(defaultPlan, 2)?.weekday).toBe(3);
    expect(restDayToSwap(defaultPlan, 4)).toBeNull();
    expect(restDayToSwap(defaultPlan, 3)).toBeNull();
  });

  it('suggests a lighter week after five steady ones', () => {
    const sessions = [1, 2, 3, 4, 5].flatMap((back) =>
      [1, 3].map((day) =>
        session(addDays(monday, day - 7 * back), [exercise('kb-swing', [[16, 10]])]),
      ),
    );
    expect(deloadReason(testData({ sessions }), monday)).toContain('Five steady weeks');
    expect(deloadReason(testData({ sessions: sessions.slice(0, 8) }), monday)).toBeNull();
    const recently = new Set([addDays(monday, -14)]);
    expect(deloadReason(testData({ sessions, deloadWeeks: recently }), monday)).toBeNull();
    const low = Array.from({ length: 35 }, (_, index) =>
      wellness(addDays(monday, index - 35), { hrv: index < 28 ? 60 : 50 }),
    );
    expect(deloadReason(testData({ wellness: low }), monday)).toContain('HRV');
  });

  it('notices what comes before good nights', () => {
    const nights = Array.from({ length: 20 }, (_, index) =>
      wellness(addDays('2026-12-01', index), { hrv: index % 2 === 0 ? 70 : 60 }),
    );
    const runs = Array.from({ length: 10 }, (_, index) =>
      activity(addDays('2026-11-30', index * 2), 'Run', { time: '07:30' }),
    );
    const found = insights(testData({ wellness: nights, activities: runs }), '2026-12-21');
    expect(found.find((entry) => entry.habit === 'run')).toMatchObject({
      text: 'After a run your HRV is 17% higher',
      good: true,
    });
  });

  it('does not take days from before the first known workout for rest days', () => {
    // Eighteen good nights that nothing is known about, then four after a run and four without.
    const nights = Array.from({ length: 26 }, (_, index) =>
      wellness(addDays('2026-11-25', index), { hrv: index < 18 ? 90 : 60 }),
    );
    const runs = [0, 2, 4, 6].map((index) => activity(addDays('2026-12-12', index), 'Run'));
    expect(insights(testData({ wellness: nights, activities: runs }), '2026-12-21')).toEqual([]);
  });
});
