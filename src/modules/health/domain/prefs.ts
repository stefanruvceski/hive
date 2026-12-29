// What the user can set in Health, with the values a new install starts with. Ids are stored.

export type Targets = {
  easySwimMeters: number;
  easySwimMaxHr: number;
  runMinMinutes: number;
  runMaxMinutes: number;
  runHrLow: number;
  runHrHigh: number;
  runHrCeiling: number;
  weightGoalKg: number | null;
  sleepHours: number;
};

export const defaultTargets: Targets = {
  easySwimMeters: 2000,
  easySwimMaxHr: 130,
  runMinMinutes: 25,
  runMaxMinutes: 30,
  runHrLow: 140,
  runHrHigh: 155,
  runHrCeiling: 170,
  weightGoalKg: null,
  sleepHours: 7.5,
};

type Measure = { title: string; unit: string; default: number; step: number; group: string };

/** What a daily ring can measure. */
export const ringKinds = {
  steps: { title: 'Steps', unit: 'steps', default: 8000, step: 500, group: 'Move' },
  minutes: { title: 'Training time', unit: 'min', default: 45, step: 5, group: 'Move' },
  calories: { title: 'Workout calories', unit: 'kcal', default: 400, step: 50, group: 'Move' },
  plan: { title: "Today's plan", unit: 'workout', default: 1, step: 0, group: 'Training' },
  zone2: { title: 'Zone 2', unit: 'min', default: 30, step: 5, group: 'Training' },
  intense: { title: 'Intense (zones 4–5)', unit: 'min', default: 10, step: 5, group: 'Training' },
  lifted: { title: 'Weight lifted', unit: 'kg', default: 2000, step: 250, group: 'Training' },
  swim: { title: 'Swim', unit: 'km', default: 1.5, step: 0.25, group: 'Cardio' },
  run: { title: 'Run', unit: 'km', default: 5, step: 0.5, group: 'Cardio' },
  sleep: { title: 'Sleep', unit: 'h', default: 7.5, step: 0.25, group: 'Health' },
  sauna: { title: 'Sauna', unit: 'min', default: 15, step: 5, group: 'Health' },
  'weigh-in': { title: 'Weigh-in', unit: 'time', default: 1, step: 0, group: 'Health' },
} as const satisfies Record<string, Measure>;
export type RingKind = keyof typeof ringKinds;
export type Ring = { kind: RingKind; amount: number };
export const maxRings = 4;
export const defaultRings: Ring[] = [
  { kind: 'steps', amount: 8000 },
  { kind: 'minutes', amount: 45 },
  { kind: 'sleep', amount: 7.5 },
];

/** What a weekly target can measure. An `average` never "finishes" in the middle of a week. */
export const goalKinds = {
  plan: { title: 'Plan', unit: 'workouts', default: 1, step: 0, group: 'Training' },
  workouts: { title: 'Workouts', unit: 'workouts', default: 5, step: 1, group: 'Training' },
  minutes: { title: 'Training time', unit: 'min', default: 300, step: 15, group: 'Training' },
  zone2: { title: 'Zone 2', unit: 'min', default: 150, step: 10, group: 'Training' },
  intense: { title: 'Intense (zones 4–5)', unit: 'min', default: 30, step: 5, group: 'Training' },
  strength: {
    title: 'Strength workouts',
    unit: 'workouts',
    default: 3,
    step: 1,
    group: 'Training',
  },
  lifted: { title: 'Weight lifted', unit: 'kg', default: 6000, step: 500, group: 'Training' },
  swim: { title: 'Swim', unit: 'km', default: 4, step: 0.5, group: 'Cardio' },
  run: { title: 'Run', unit: 'km', default: 10, step: 1, group: 'Cardio' },
  sauna: { title: 'Sauna', unit: 'min', default: 57, step: 5, group: 'Health' },
  sleep: { title: 'Sleep, average', unit: 'h', default: 7.5, step: 0.25, group: 'Health' },
  steps: { title: 'Steps, average', unit: 'steps', default: 8000, step: 500, group: 'Health' },
  'weigh-ins': { title: 'Weigh-ins', unit: 'times', default: 3, step: 1, group: 'Health' },
  early: { title: 'Before 07:00', unit: 'workouts', default: 3, step: 1, group: 'Habits' },
  rest: { title: 'Rest days', unit: 'days', default: 1, step: 1, group: 'Habits' },
} as const satisfies Record<string, Measure>;
export type GoalKind = keyof typeof goalKinds;
export type Goal = { kind: GoalKind; amount: number };
export const maxGoals = 4;
export const isAverage = (kind: GoalKind) => kind === 'sleep' || kind === 'steps';
export const defaultGoals: Goal[] = [
  { kind: 'plan', amount: 1 },
  { kind: 'zone2', amount: 150 },
  { kind: 'sauna', amount: 57 },
];

/** Everything Health may remind about. */
export const noticeKinds = {
  morning: { title: 'Morning plan', about: '06:00, today’s workout', on: true },
  'pre-workout': {
    title: 'Before the workout',
    about: '30 minutes before, for early workouts instead of the morning plan',
    on: true,
  },
  evening: { title: 'Not trained yet', about: '19:00, if the workout isn’t done', on: true },
  missed: { title: 'Missed yesterday', about: '08:00 the next morning', on: true },
  'rest-day': { title: 'Rest day', about: '08:00 on rest days', on: false },
  sauna: { title: 'Sauna', about: '20:00 on sauna days', on: true },
  rings: { title: 'Rings to close', about: '20:00, what is left today', on: true },
  bedtime: { title: 'Bedtime', about: '22:00 after a short night', on: false },
  'weigh-in': { title: 'Weigh-in', about: '08:00 after 3 days without', on: false },
  'plan-review': { title: 'Plan next week', about: 'Sunday 18:00', on: true },
  'coach-daily': { title: 'Daily coach', about: '06:15 every morning', on: false },
  'week-recap': { title: 'Week recap', about: 'Sunday 19:00, opens the coach', on: true },
  'month-recap': { title: 'Month recap', about: 'On the 1st, 09:00', on: true },
  deload: { title: 'Lighter week', about: 'Monday, when one is due', on: true },
  'no-data': { title: 'Watch not syncing', about: 'After 3 days without workouts', on: true },
} as const satisfies Record<string, { title: string; about: string; on: boolean }>;
export type NoticeKind = keyof typeof noticeKinds;

/** News shown on the Week tab after a sync. */
export const newsKinds = {
  'low-recovery': 'Low recovery',
  'workout-done': 'Workout analysis',
  'personal-best': 'Personal bests',
  'target-hit': 'Weekly targets reached',
  'rings-closed': 'All rings closed',
  badge: 'Badges and challenges',
} as const;
export type NewsKind = keyof typeof newsKinds;

export const weekSections = {
  news: 'News',
  today: "Today's workout",
  rings: 'Daily rings',
  recovery: 'Recovery',
  coachDay: 'Daily coach',
  week: 'Week plan',
  goals: 'Weekly targets',
  coachWeek: 'Weekly coach',
  sleep: "Last night's sleep",
  compare: 'This week vs last week',
  insights: 'What helps you sleep',
} as const;
export type WeekSection = keyof typeof weekSections;

export const trendSections = {
  month: 'Month calendar',
  challenges: 'Challenges and badges',
  year: 'Year in review',
  strength: 'Strength progress',
  time: 'Training time',
  compliance: 'Workouts done',
  swimPace: 'Easy swim pace',
  swimMax: 'Intense swim, max HR',
  runPace: 'Run pace',
  runHr: 'Run heart rate',
  hrv: 'HRV',
  sleep: 'Sleep',
  stages: 'Sleep stages',
  restingHr: 'Resting heart rate',
  weight: 'Weight',
} as const;
export type TrendSection = keyof typeof trendSections;

export type Layout<T extends string> = { order: T[]; hidden: T[] };

export const shareColors = ['health', 'habits', 'money', 'wallet', 'split', 'accent'] as const;
export type ShareStyle = {
  color: (typeof shareColors)[number];
  map: 'streets' | 'satellite' | 'route' | 'none';
  zones: boolean;
  numbers: boolean;
};

export type Prefs = {
  targets: Targets;
  rings: Ring[];
  goals: Goal[];
  notices: Partial<Record<NoticeKind, boolean>>;
  news: Partial<Record<NewsKind, boolean>>;
  week: Layout<WeekSection>;
  trends: Layout<TrendSection>;
  share: ShareStyle;
  /** Kettlebells within reach, in kg, lightest first. */
  bells: number[];
  /** Add warm-up sets before the working sets. */
  warmups: boolean;
  /** Seconds between sets. */
  restSeconds: number;
  /** The current set and the rest timer as a notification. */
  liveWorkout: boolean;
  /** Read from and write to Health Connect. */
  healthConnect: boolean;
  /** Empty = the owner of the key. */
  intervalsAthlete: string;
  /** The model the coach asks; empty = the newest one the key can use. */
  coachModel: string;
};

const keysOf = <T extends object>(value: T) => Object.keys(value) as (keyof T & string)[];

export const defaultPrefs: Prefs = {
  targets: defaultTargets,
  rings: defaultRings,
  goals: defaultGoals,
  notices: {},
  news: {},
  week: { order: keysOf(weekSections), hidden: [] },
  trends: { order: keysOf(trendSections), hidden: [] },
  share: { color: 'health', map: 'streets', zones: true, numbers: true },
  bells: [8, 12, 16, 20, 24, 28, 32],
  warmups: true,
  restSeconds: 90,
  liveWorkout: true,
  healthConnect: false,
  intervalsAthlete: '',
  coachModel: '',
};

export const noticeOn = (prefs: Prefs, kind: NoticeKind): boolean =>
  prefs.notices[kind] ?? noticeKinds[kind].on;

export const newsOn = (prefs: Prefs, kind: NewsKind): boolean => prefs.news[kind] ?? true;

/** The sections in the user's order; ones added to the app later come at their usual place. */
export function visibleSections<T extends string>(layout: Layout<T>, all: Record<T, string>): T[] {
  return orderedSections(layout, all).filter((section) => !layout.hidden.includes(section));
}

export function orderedSections<T extends string>(layout: Layout<T>, all: Record<T, string>): T[] {
  const known = Object.keys(all) as T[];
  const order = layout.order.filter((section) => section in all);
  known.forEach((section, index) => {
    if (order.includes(section)) return;
    const before = known.slice(0, index).findLast((other) => order.includes(other));
    order.splice(before === undefined ? 0 : order.indexOf(before) + 1, 0, section);
  });
  return order;
}

/** Saved preferences over the defaults, key by key: a new or damaged key keeps its default. */
export function readPrefs(rows: readonly { key: string; value: unknown }[]): Prefs {
  const saved: Record<string, unknown> = Object.fromEntries(
    rows.map((row) => [row.key, row.value]),
  );
  const merged: Record<string, unknown> = { ...defaultPrefs };
  for (const [key, fallback] of Object.entries(defaultPrefs)) {
    const value = saved[key];
    if (value === undefined || value === null || typeof value !== typeof fallback) continue;
    if (Array.isArray(fallback) !== Array.isArray(value)) continue;
    merged[key] =
      typeof fallback === 'object' && !Array.isArray(fallback)
        ? { ...fallback, ...(value as object) }
        : value;
  }
  const prefs = merged as Prefs;
  return {
    ...prefs,
    rings: prefs.rings.filter((ring) => ring.kind in ringKinds).slice(0, maxRings),
    goals: prefs.goals.filter((goal) => goal.kind in goalKinds).slice(0, maxGoals),
    bells: prefs.bells.length > 0 ? prefs.bells : defaultPrefs.bells,
  };
}
