// Everything the rules look at, in one read-only snapshot with the lookups they need.
import { mondayOf, weekdayOf } from './days';
import type { Prefs } from './prefs';
import type {
  Activity,
  IntensityDay,
  Night,
  PlanDay,
  PlannedWorkout,
  Session,
  Weight,
  Wellness,
} from './types';

export type HealthParts = {
  prefs: Prefs;
  /** The plan of every week without its own. */
  plan: readonly PlanDay[];
  /** By Monday. */
  weekPlans: ReadonlyMap<string, readonly PlanDay[]>;
  /** Exercises given to strength days; none = as last time. */
  workouts: readonly PlannedWorkout[];
  activities: readonly Activity[];
  sessions: readonly Session[];
  weights: readonly Weight[];
  wellness: readonly Wellness[];
  nights: readonly Night[];
  intensity: readonly IntensityDay[];
  /** Days checked off by hand. */
  doneByHand: ReadonlySet<string>;
  /** Mondays of lighter weeks. */
  deloadWeeks: ReadonlySet<string>;
  /** When the parts are only the last months: the first day there is anything about. */
  startedOn?: string | null;
};

export type HealthData = Omit<HealthParts, 'startedOn'> & {
  /** The first day anything is known about; null for a new user. Before it nothing was missed. */
  startedOn: string | null;
  /** Oldest first, like every list here. */
  activitiesOn: ReadonlyMap<string, readonly Activity[]>;
  sessionsOn: ReadonlyMap<string, readonly Session[]>;
  wellnessOn: ReadonlyMap<string, Wellness>;
  nightOn: ReadonlyMap<string, Night>;
  intensityOn: ReadonlyMap<string, IntensityDay>;
};

const byDate = <T extends { date: string }>(a: T, b: T) =>
  a.date < b.date ? -1 : a.date > b.date ? 1 : 0;

function group<T extends { date: string }>(rows: readonly T[]): Map<string, T[]> {
  const days = new Map<string, T[]>();
  for (const row of rows) {
    const day = days.get(row.date);
    if (day) day.push(row);
    else days.set(row.date, [row]);
  }
  return days;
}

const keyed = <T extends { date: string }>(rows: readonly T[]) =>
  new Map(rows.map((row) => [row.date, row]));

export function healthData(parts: HealthParts): HealthData {
  const activities = [...parts.activities].sort(
    (a, b) => byDate(a, b) || (a.time < b.time ? -1 : 1),
  );
  const sessions = [...parts.sessions].sort(
    (a, b) => byDate(a, b) || ((a.startedAt ?? '') < (b.startedAt ?? '') ? -1 : 1),
  );
  const known = [activities[0]?.date, sessions[0]?.date, ...parts.doneByHand].filter(
    (day) => day !== undefined,
  );
  return {
    ...parts,
    startedOn:
      parts.startedOn !== undefined
        ? parts.startedOn
        : known.length === 0
          ? null
          : known.reduce((a, b) => (a < b ? a : b)),
    activities,
    sessions,
    weights: [...parts.weights].sort(byDate),
    wellness: [...parts.wellness].sort(byDate),
    nights: [...parts.nights].sort(byDate),
    activitiesOn: group(activities),
    sessionsOn: group(sessions),
    wellnessOn: keyed(parts.wellness),
    nightOn: keyed(parts.nights),
    intensityOn: keyed(parts.intensity),
  };
}

export const activitiesOn = (data: HealthData, day: string): readonly Activity[] =>
  data.activitiesOn.get(day) ?? [];

/** The day's workouts that count: finished, or with something ticked off. */
export const loggedOn = (data: HealthData, day: string): readonly Session[] =>
  (data.sessionsOn.get(day) ?? []).filter(isLogged);

export const isLogged = (session: Session): boolean =>
  session.finished || session.exercises.some((exercise) => exercise.done);

/**
 * The workouts of ordinary weeks. What to lift next goes on from these: after a lighter week it
 * would otherwise start from the light bells.
 */
export const ordinarySessions = (
  data: Pick<HealthData, 'sessions' | 'deloadWeeks'>,
): readonly Session[] =>
  data.deloadWeeks.size === 0
    ? data.sessions
    : data.sessions.filter((session) => !data.deloadWeeks.has(mondayOf(session.date)));

/** Rows of the days `from`…`to`, both included. */
export const between = <T extends { date: string }>(
  rows: readonly T[],
  from: string,
  to: string,
): T[] => rows.filter((row) => row.date >= from && row.date <= to);

export const planOfWeek = (data: HealthData, monday: string): readonly PlanDay[] =>
  data.weekPlans.get(monday) ?? data.plan;

export const planFor = (data: HealthData, day: string): PlanDay | null =>
  planOfWeek(data, mondayOf(day)).find((plan) => plan.weekday === weekdayOf(day)) ?? null;
