import { addDays, momentOf } from './days';
import { newsFor, personalBest } from './news';
import { planNotices } from './notices';
import { formatExact } from './numbers';
import { defaultPlan } from './plan';
import { defaultPrefs, noticeKinds } from './prefs';
import { badges, challenges, goalDate, weightPerWeek, weightTrend, yearStats } from './progress';
import { bedtimeSpread, nightClock, nightStats, regularity, scoreWord, sleepDebt } from './sleep';
import { favourites } from './strength';
import { activity, exercise, night, session, testData, wellness } from './test-data';
import { allWorkouts } from './workout-list';

const today = '2026-12-23'; // a Wednesday

describe('sleep', () => {
  const good = night(today, [
    ['awake', 10],
    ['light', 240],
    ['deep', 90],
    ['awake', 5],
    ['rem', 110],
    ['awake', 1],
    ['light', 30],
  ]);

  it('measures a night', () => {
    const stats = nightStats(good);
    expect(stats).toMatchObject({
      inBed: 486,
      asleep: 470,
      deep: 90,
      rem: 110,
      light: 270,
      latency: 10,
      awakeInside: 6,
      awakenings: 1,
      efficiency: 97,
      staged: true,
    });
    expect(stats.score).toBeGreaterThan(95);
    expect(scoreWord(stats.score)).toBe('Excellent');
    expect(nightClock(good.start, good)).toBe('00:00');
  });

  it('scores a night without stages on what it knows', () => {
    const plain = { ...good, stages: [] };
    expect(nightStats(plain)).toMatchObject({ staged: false, score: 100, deep: 0 });
    const short = night(today, [['light', 200], ['awake', 90], ['light', 60]]); // prettier-ignore
    expect(scoreWord(nightStats(short).score)).toBe('Poor');
  });

  it('knows regular nights from irregular ones', () => {
    const nights = (shift: (index: number) => number) =>
      Array.from({ length: 7 }, (_, index) =>
        night(addDays(today, index - 6), [['asleep', 480]], shift(index)),
      );
    expect(regularity(nights(() => 0), today)).toBe(100); // prettier-ignore
    expect(regularity(nights((i) => (i % 2) * 120), today)).toBeLessThan(75); // prettier-ignore
    expect(regularity(nights(() => 0).slice(0, 4), today)).toBeNull();
    expect(bedtimeSpread(nights(() => 0), today)).toBe(0); // prettier-ignore
    expect(bedtimeSpread(nights((i) => (i % 2) * 60), today)).toBeGreaterThan(25); // prettier-ignore
  });

  it('adds up what is missing', () => {
    const nights = [360, 420, 510].map((minutes, index) =>
      night(addDays(today, index - 2), [['asleep', minutes]]),
    );
    // 90 + 30 short, 60 over (repays at most half).
    expect(sleepDebt(nights, today, 7.5)).toBe(60);
  });
});

describe('weight', () => {
  const weights = Array.from({ length: 28 }, (_, index) => ({
    date: addDays(today, index - 27),
    kg: 84 - index * 0.05,
    source: 'watch' as const,
  }));

  it('fits a trend and says when the goal comes', () => {
    const trend = weightTrend(weights);
    const perWeek = weightPerWeek(trend, today);
    expect(perWeek).toBeCloseTo(-0.33, 1);
    expect(goalDate(82.7, 82, -0.35, today)).toBe(addDays(today, 14));
    expect(goalDate(82.7, 85, -0.35, today)).toBeNull();
    expect(goalDate(82.7, 82, null, today)).toBeNull();
    expect(weightPerWeek(trend.slice(0, 3), today)).toBeNull();
  });
});

const swings = (date: string, kg: number, more = {}) =>
  session(date, [exercise('kb-swing', [[kg, 10], [kg, 10]])], more); // prettier-ignore

describe('challenges, badges and the year', () => {
  const data = testData({
    activities: [
      activity('2026-12-07', 'Swim', { meters: 3200, seconds: 4000 }),
      activity('2026-12-11', 'Run', { meters: 10_400, seconds: 3400, time: '06:30' }),
      activity('2025-06-11', 'Run', { meters: 5000 }),
    ],
    sessions: [
      swings('2026-12-08', 16, { saunaMinutes: 60 }),
      swings('2026-12-15', 20, { saunaMinutes: 60, kind: 'strength-upper' }),
    ],
    wellness: [wellness('2026-12-08', { hrv: 60, sleepSeconds: 27_000 })],
  });

  it('follows the month', () => {
    const list = challenges(data, today);
    expect(list.find((entry) => entry.id === 'swim')?.current).toBeCloseTo(3.2);
    expect(list.find((entry) => entry.id === 'sauna')).toMatchObject({ current: 2, done: false });
    expect(list.find((entry) => entry.id === 'plan')?.current).toBe(4);
  });

  it('keeps a badge for good', () => {
    // Four perfect weeks, two years ago.
    const first = '2024-12-02';
    const days = Array.from({ length: 28 }, (_, index) => addDays(first, index));
    const old = testData({ doneByHand: new Set(days) });
    const streak = badges(old, today).find((badge) => badge.id === 'streak-4');
    expect(streak?.earnedOn).toBe('2024-12-29');
  });

  it('hands out badges on the day they were earned', () => {
    const earned = badges(data, today).filter((badge) => badge.earnedOn);
    expect(earned.map((badge) => [badge.id, badge.earnedOn])).toEqual([
      ['first', '2026-12-08'],
      ['swim-3', '2026-12-07'],
      ['run-10', '2026-12-11'],
    ]);
  });

  it('sums up the year', () => {
    expect(yearStats(data, 2026, today)).toMatchObject({
      done: 4,
      activeDays: 4,
      longestRunKm: 10.4,
      strengthWorkouts: 2,
      liftedKg: 720,
      records: 1,
      topExercise: 'kb-swing',
      saunaHours: 2,
      bestMonth: { name: 'December', done: 4 },
      longestStreak: 0,
      hrv: 60,
    });
  });
});

describe('news', () => {
  it('tells about the workout, a personal best and new badges', () => {
    const runs = [40, 30, 20].map((back) =>
      activity(addDays(today, -back), 'Run', { meters: 5000, seconds: 1700 }),
    );
    const walk = activity(today, 'Walk', { meters: 5000, seconds: 3000 });
    const best = activity(addDays(today, -1), 'Run', { meters: 5000, seconds: 1500 });
    const data = testData({ activities: [...runs, best, walk], sessions: [swings(today, 16)] });
    expect(personalBest(data, best)).toBe('Fastest run in 90 days: 5:00/km over 5,00 km.');
    const kinds = newsFor(data, today).map((item) => item.kind);
    expect(kinds).toEqual(expect.arrayContaining(['workout-done', 'personal-best', 'badge']));
    const quiet = testData({
      ...data,
      prefs: { ...defaultPrefs, news: { badge: false, 'personal-best': false } },
    });
    expect(newsFor(quiet, today).map((item) => item.kind)).toEqual(['workout-done']);
  });
});

describe('reminders', () => {
  const all = Object.fromEntries(Object.keys(noticeKinds).map((kind) => [kind, true]));
  const prefs = { ...defaultPrefs, notices: all };
  const kindsOn = (data: ReturnType<typeof testData>, now: Date, day: string) =>
    planNotices(data, now, today)
      .filter((notice) => notice.date === day)
      .map((notice) => notice.kind);

  it('plans a week, only ahead of now', () => {
    const now = momentOf(today, '07:00');
    const notices = planNotices(testData({ prefs }), now, today);
    expect(notices.every((notice) => notice.at > now)).toBe(true);
    expect(new Set(notices.map((notice) => notice.id)).size).toBe(notices.length);
    // Thursday: upper body at 06:00 with sauna.
    expect(kindsOn(testData({ prefs }), now, addDays(today, 1))).toEqual(
      expect.arrayContaining(['pre-workout', 'evening', 'sauna']),
    );
    expect(kindsOn(testData({ prefs }), now, '2026-12-27')).toEqual(
      expect.arrayContaining(['plan-review', 'week-recap']),
    );
  });

  describe('says a thing once', () => {
    const thursday = addDays(today, 1);
    const night = momentOf(thursday, '00:01');
    /** Thursday's reminders with its workout at `time`. */
    const about = (time: string, more: Parameters<typeof testData>[0] = {}) => {
      const plan = defaultPlan.map((day) =>
        day.weekday === 4 ? { ...day, time, note: 'Slow and steady' } : day,
      );
      return planNotices(testData({ prefs, plan, ...more }), night, thursday).filter(
        (notice) => notice.date === thursday,
      );
    };
    const workoutKinds = ['morning', 'pre-workout', 'evening'];
    const kindsAt = (time: string, more?: Parameters<typeof testData>[0]) =>
      about(time, more)
        .map((notice) => notice.kind)
        .filter((kind) => workoutKinds.includes(kind));

    it.each([
      ['06:00', ['pre-workout', 'evening']],
      ['07:00', ['pre-workout', 'evening']],
      ['07:01', ['morning', 'pre-workout', 'evening']],
      ['18:00', ['morning', 'pre-workout', 'evening']],
      // At 19:00 "Still time for it?" would come together with "in 30 minutes".
      ['19:30', ['morning', 'pre-workout']],
      // Half an hour before is another day, so there is only the morning one.
      ['00:15', ['morning', 'evening']],
    ])('a workout at %s: %j', (time, kinds) => {
      expect(kindsAt(time)).toEqual(kinds);
    });

    it('the morning plan stays when the one before the workout is off', () => {
      const off = { ...defaultPrefs, notices: { 'pre-workout': false } };
      expect(kindsAt('06:00', { prefs: off })).toEqual(['morning', 'evening']);
    });

    it('an early reminder says what the morning one would have', () => {
      const early = (more?: Parameters<typeof testData>[0]) =>
        about('06:00', more).find((notice) => notice.kind === 'pre-workout')?.body;
      expect(early()).toBe('Slow and steady');
      const tired = [wellness(thursday, { sleepSeconds: 5 * 3600 })];
      expect(early({ wellness: tired })).toMatch(/Keep today easy\. Slow and steady$/);
    });

    it('leaves the sauna out of the rings while it has its own reminder', () => {
      const rings = [{ kind: 'sauna' as const, amount: 15 }, { kind: 'steps' as const, amount: 8000 }]; // prettier-ignore
      const body = (notices: Record<string, boolean>, shown = rings) =>
        about('06:00', { prefs: { ...defaultPrefs, notices, rings: shown } }).find(
          (notice) => notice.kind === 'rings',
        )?.body;
      expect(body(all)).toBe('Steps 0 / 8.000 steps');
      expect(body(all, rings.slice(0, 1))).toBeUndefined();
      expect(body({ ...all, sauna: false })).toContain('Sauna');
    });

    it('reviews the week in one reminder, which opens the coach', () => {
      const sunday = '2026-12-27';
      const evening = planNotices(testData({ prefs }), momentOf(sunday, '18:30'), sunday);
      const week = evening.filter((notice) => /week/i.test(notice.title));
      expect(week).toMatchObject([
        { kind: 'week-recap', at: momentOf(sunday, '19:00'), to: 'coach', date: sunday },
      ]);
      expect(week[0]?.body).toContain('0 minutes of training');
    });
  });

  it('takes a reminder away once the workout is done', () => {
    const thursday = addDays(today, 1);
    const now = momentOf(thursday, '12:00');
    const kinds = (sessions: ReturnType<typeof session>[]) =>
      planNotices(testData({ prefs, sessions }), now, thursday)
        .filter((notice) => notice.date === thursday)
        .map((notice) => notice.kind);
    expect(kinds([])).toContain('evening');
    const done = swings(thursday, 16, { kind: 'strength-upper', saunaMinutes: 15 });
    expect(kinds([done])).not.toContain('evening');
    expect(kinds([done])).not.toContain('sauna');
  });

  it('tells the next morning about a missed workout, never about a missed rest day', () => {
    const thursday = '2026-12-24';
    const missedOn = (day: string, sessions: ReturnType<typeof session>[] = []) =>
      planNotices(testData({ prefs, sessions }), momentOf(day, '12:00'), day)
        .filter((notice) => notice.kind === 'missed')
        .map((notice) => notice.date);
    expect(missedOn(thursday)).toEqual(['2026-12-25']);
    expect(missedOn(thursday, [swings(thursday, 16, { kind: 'strength-upper' })])).toEqual([]);
    // Wednesday is for a walk.
    expect(missedOn(today)).toEqual([]);
  });

  it('says what is missing: a workout, sleep, weight, the watch', () => {
    const old = [activity(addDays(today, -10), 'Run')];
    const data = testData({
      prefs,
      activities: old,
      wellness: [wellness(today, { sleepSeconds: 20_000 })],
      weights: [{ date: addDays(today, -9), kg: 80, source: 'manual' }],
    });
    const kinds = kindsOn(data, momentOf(today, '05:00'), today);
    expect(kinds).toEqual(expect.arrayContaining(['missed', 'bedtime', 'weigh-in', 'rings']));
    expect(kinds).not.toContain('evening');
    // Sunday, Monday, Tuesday: strength, swim, strength; not enough to say the watch is silent.
    expect(kinds).not.toContain('no-data');
    const monday = '2026-12-28';
    const silent = planNotices(data, momentOf(monday, '08:00'), monday);
    expect(silent.map((notice) => notice.kind)).toContain('no-data');
  });

  it('keeps quiet when switched off', () => {
    const off = Object.fromEntries(Object.keys(noticeKinds).map((kind) => [kind, false]));
    const data = testData({ prefs: { ...defaultPrefs, notices: off } });
    expect(planNotices(data, momentOf(today, '05:00'), today)).toEqual([]);
  });
});

describe('lists and labels', () => {
  const swing = (timed: boolean) => exercise('kb-swing', [[16, 20]], { name: 'Swing', timed });

  it('an opened, empty workout hides neither itself nor the watch', () => {
    const data = testData({
      sessions: [session(today, [], { finished: false })],
      activities: [activity(today, 'WeightTraining', { name: 'Strength' })],
    });
    expect(allWorkouts(data)).toMatchObject([{ data: [{ title: 'Strength' }] }]);
  });

  it('favourites keep swings by the clock apart from counted ones', () => {
    const days = ['2026-12-01', '2026-12-03', '2026-12-05'];
    const sessions = days.flatMap((day) => [
      session(day, [swing(false)]),
      session(day, [swing(true)]),
    ]);
    expect(favourites(sessions).map(({ timed }) => timed)).toEqual([false, true]);
    expect(favourites(sessions.slice(0, 2))).toEqual([]);
  });

  it('writes a target as it was set', () => {
    expect([7.25, 7.5, 8000, 1.75].map(formatExact)).toEqual(['7,25', '7,5', '8.000', '1,75']);
  });
});

describe('news that must not say too much', () => {
  const monday = '2026-12-21';

  it('does not call a day a rest day before it is over', () => {
    const prefs = { ...defaultPrefs, goals: [{ kind: 'rest' as const, amount: 1 }] };
    const data = testData({ prefs, activities: [activity('2026-12-14', 'Run')] });
    const hits = (today: string) => newsFor(data, today).filter((item) => item.kind === 'target-hit'); // prettier-ignore
    expect(hits(monday)).toEqual([]);
    expect(hits(addDays(monday, 1))).toHaveLength(1);
  });

  it('tells about a workout once, however many recordings the watch made of it', () => {
    const data = testData({
      sessions: [session('2026-12-22', [exercise('kb-swing', [[16, 10]])])],
      activities: [
        activity('2026-12-22', 'WeightTraining', { id: 'a', time: '06:00' }),
        activity('2026-12-22', 'WeightTraining', { id: 'b', time: '06:40' }),
      ],
    });
    const done = newsFor(data, '2026-12-22').filter((item) => item.kind === 'workout-done');
    expect(done.map((item) => item.id)).toEqual(['workout-done:a']);
  });
});
