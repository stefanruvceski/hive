// Health Connect's records as our days and nights. Pure; data/health-connect.android.ts reads them.
import { toIsoDate } from './days';
import { average, sum } from './numbers';
import type { Night, SleepStage, SleepStageKind, Weight } from './types';

type ZoneOffset = { totalSeconds: number };

export type PhoneSleep = {
  startTime: string;
  endTime: string;
  /** Where the night was slept; some apps leave it out. */
  startZoneOffset?: ZoneOffset | null;
  endZoneOffset?: ZoneOffset | null;
  stages?: { startTime: string; endTime: string; stage: number }[];
  metadata?: { dataOrigin?: string };
};

export type PhoneRecords = {
  /** Already added up per day by Health Connect, so two apps don't count a step twice. */
  steps: { startTime: string; count: number }[];
  sleep: PhoneSleep[];
  weights: { time: string; kg: number }[];
  hrv: { time: string; value: number }[];
  restingHr: { time: string; value: number }[];
};

export type PhoneDay = {
  date: string;
  steps: number | null;
  sleepSeconds: number | null;
  hrv: number | null;
  restingHr: number | null;
};

export type PhoneHealth = { days: PhoneDay[]; nights: Night[]; weights: Weight[] };

/** Health Connect's stage numbers. */
const stageKinds: Record<number, SleepStageKind | undefined> = {
  1: 'awake',
  2: 'asleep',
  3: 'awake',
  4: 'light',
  5: 'deep',
  6: 'rem',
};

const dayOf = (time: string) => toIsoDate(new Date(time));
const epoch = (time: string) => Math.round(Date.parse(time) / 1000);

function groupBy<T>(rows: readonly T[], keyOf: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

const stagesOf = (sleep: PhoneSleep): SleepStage[] =>
  (sleep.stages ?? [])
    .flatMap(({ startTime, endTime, stage }) => {
      const kind = stageKinds[stage];
      return kind ? [{ start: epoch(startTime), end: epoch(endTime), kind }] : [];
    })
    .sort((a, b) => a.start - b.start);

/** The day you woke up, on the clock of the place you slept at. */
const wokeOn = ({ endTime, endZoneOffset }: PhoneSleep) =>
  endZoneOffset
    ? new Date(Date.parse(endTime) + endZoneOffset.totalSeconds * 1000).toISOString().slice(0, 10)
    : dayOf(endTime);

const lengthOf = (sleep: PhoneSleep) => epoch(sleep.endTime) - epoch(sleep.startTime);

/** Seconds asleep: the sleeping stages, or the whole time without stages. */
function asleepIn(sleep: PhoneSleep): number {
  const stages = stagesOf(sleep);
  return stages.length === 0
    ? lengthOf(sleep)
    : sum(stages.filter((s) => s.kind !== 'awake').map((s) => s.end - s.start));
}

/** The longest first. Two apps may have written the same night: of sleeps that overlap one counts. */
function apart(sleeps: readonly PhoneSleep[]): PhoneSleep[] {
  const kept: PhoneSleep[] = [];
  for (const sleep of [...sleeps].sort((a, b) => lengthOf(b) - lengthOf(a))) {
    const overlaps = kept.some(
      (other) =>
        epoch(sleep.startTime) < epoch(other.endTime) &&
        epoch(sleep.endTime) > epoch(other.startTime),
    );
    if (!overlaps) kept.push(sleep);
  }
  return kept;
}

export function readPhoneHealth(records: PhoneRecords): PhoneHealth {
  const days = new Map<string, PhoneDay>();
  const put = (date: string, values: Partial<PhoneDay>) => {
    const empty = { date, steps: null, sleepSeconds: null, hrv: null, restingHr: null };
    days.set(date, { ...(days.get(date) ?? empty), ...values });
  };
  for (const { startTime, count } of records.steps) {
    if (count > 0) put(dayOf(startTime), { steps: count });
  }
  const nights: Night[] = [];
  // A night belongs to the day you wake up.
  for (const [date, all] of groupBy(records.sleep, wokeOn)) {
    const sleeps = apart(all);
    const [main] = sleeps;
    if (!main) continue;
    put(date, { sleepSeconds: sum(sleeps.map(asleepIn)) });
    nights.push({
      date,
      start: epoch(main.startTime),
      end: epoch(main.endTime),
      offsetMinutes: main.startZoneOffset
        ? main.startZoneOffset.totalSeconds / 60
        : -new Date(main.startTime).getTimezoneOffset(),
      source: main.metadata?.dataOrigin ?? '',
      stages: stagesOf(main),
    });
  }
  for (const [date, rows] of groupBy(records.hrv, (row) => dayOf(row.time))) {
    put(date, { hrv: average(rows.map((row) => row.value)) });
  }
  for (const [date, rows] of groupBy(records.restingHr, (row) => dayOf(row.time))) {
    put(date, { restingHr: average(rows.map((row) => row.value)) });
  }
  const weights = [...groupBy(records.weights, (row) => dayOf(row.time))].map(([date, rows]) => {
    const last = rows.reduce((a, b) => (a.time > b.time ? a : b));
    return { date, kg: last.kg, source: 'health-connect' as const };
  });
  return { days: [...days.values()], nights, weights };
}
