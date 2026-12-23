// Sleep measures over the watch's stages: the standard ones (efficiency, latency, wake after sleep
// onset, regularity) and an open 0–100 score.
import { addDays, daysBetween } from './days';
import { between } from './health-data';
import { average, clamp, sum } from './numbers';
import type { Night, SleepStage, SleepStageKind } from './types';

/** Healthy adults' share of sleep, in percent. */
export const DEEP_RANGE = [13, 23] as const;
export const REM_RANGE = [20, 25] as const;

export type ScorePart = { name: string; points: number; of: number };

export type NightStats = {
  night: Night;
  /** Minutes. */
  inBed: number;
  asleep: number;
  awake: number;
  deep: number;
  light: number;
  rem: number;
  /** Percent of the time in bed spent asleep. */
  efficiency: number;
  /** Minutes until the first sleep. */
  latency: number;
  /** Minutes awake between falling asleep and getting up. */
  awakeInside: number;
  /** Times awake for two minutes or more. */
  awakenings: number;
  staged: boolean;
  score: number;
  parts: ScorePart[];
};

const minutes = (stage: SleepStage) => (stage.end - stage.start) / 60;

/** Without stages, the whole night is one stretch of sleep. */
export const stagesOf = (night: Night): readonly SleepStage[] =>
  night.stages.length > 0 ? night.stages : [{ start: night.start, end: night.end, kind: 'asleep' }];

/** 1 inside the range, down to 0 at the outer ends. */
function inRange(value: number, [low, high]: readonly [number, number], zero: [number, number]) {
  if (value < low) return clamp((value - zero[0]) / (low - zero[0]), 0, 1);
  return value > high ? clamp((zero[1] - value) / (zero[1] - high), 0, 1) : 1;
}

export function nightStats(night: Night, targetHours = 8): NightStats {
  const stages = stagesOf(night);
  const staged = stages.some((stage) => stage.kind !== 'asleep');
  const total = (kind: SleepStageKind) =>
    sum(stages.filter((stage) => stage.kind === kind).map(minutes));
  const deep = total('deep');
  const rem = total('rem');
  const light = total('light') + (staged ? total('asleep') : 0);
  const asleep = deep + rem + total('light') + total('asleep');
  const inBed = (night.end - night.start) / 60;
  const sleeping = stages.filter((stage) => stage.kind !== 'awake');
  const first = sleeping[0];
  const last = sleeping.at(-1);
  const inside = stages.filter(
    (stage) =>
      stage.kind === 'awake' &&
      first &&
      last &&
      stage.start >= first.end &&
      stage.end <= last.start,
  );
  const awakeInside = sum(inside.map(minutes));
  const efficiency = inBed > 0 ? (asleep / inBed) * 100 : 0;
  const part = (name: string, share: number, of: number): ScorePart => ({
    name,
    points: Math.round(clamp(share, 0, 1) * of),
    of,
  });
  const parts = [
    part('Duration', (asleep / 60 - 4) / (targetHours - 4), 40),
    part('Efficiency', (efficiency - 75) / 15, 20),
    part('Continuity', (80 - awakeInside) / 60, 10),
  ];
  if (staged && asleep > 0) {
    parts.push(
      part('Deep sleep', inRange((deep / asleep) * 100, DEEP_RANGE, [3, 35]), 15),
      part('REM sleep', inRange((rem / asleep) * 100, REM_RANGE, [5, 40]), 15),
    );
  }
  const points = sum(parts.map((entry) => entry.points));
  return {
    night,
    inBed: Math.round(inBed),
    asleep: Math.round(asleep),
    awake: Math.round(Math.max(0, inBed - asleep)),
    deep: Math.round(deep),
    light: Math.round(light),
    rem: Math.round(rem),
    efficiency: Math.round(efficiency),
    latency: first ? Math.round((first.start - night.start) / 60) : 0,
    awakeInside: Math.round(awakeInside),
    awakenings: inside.filter((stage) => minutes(stage) >= 2).length,
    staged,
    score: clamp(Math.round((points / sum(parts.map((entry) => entry.of))) * 100), 0, 100),
    parts,
  };
}

/** Percent of the sleep spent in deep or REM. */
export const shareOf = (stats: NightStats, kind: 'deep' | 'rem' | 'light'): number =>
  stats.asleep === 0 ? 0 : (stats[kind] / stats.asleep) * 100;

export const scoreWord = (score: number): string =>
  score >= 85 ? 'Excellent' : score >= 70 ? 'Good' : score >= 55 ? 'Fair' : 'Poor';

/** `HH:MM` where the night was slept, whatever the phone's time zone is now. */
export const nightClock = (epoch: number, night: Pick<Night, 'offsetMinutes'>): string =>
  new Date((epoch + night.offsetMinutes * 60) * 1000).toISOString().slice(11, 16);

const EPOCH = 300;
const DAY = 86_400;

/**
 * Sleep Regularity Index (Phillips et al., 2017): how often you are in the same state, asleep or
 * awake, 24 hours apart; 100 = the same every day. Null without five nights in a row.
 */
export function regularity(nights: readonly Night[], today: string, days = 7): number | null {
  const recent = between(nights, addDays(today, 1 - days), today);
  const first = recent[0];
  const last = recent.at(-1);
  if (recent.length < 5 || !first || !last) return null;
  if (daysBetween(first.date, last.date) !== recent.length - 1) return null;
  const asleep = new Set<number>();
  for (const night of recent) {
    for (const stage of stagesOf(night)) {
      if (stage.kind === 'awake') continue;
      for (let at = Math.floor(stage.start / EPOCH); at * EPOCH < stage.end; at += 1) {
        asleep.add(at);
      }
    }
  }
  let same = 0;
  let total = 0;
  const step = DAY / EPOCH;
  const from = Math.floor((first.start - 6 * 3600) / EPOCH);
  for (let at = from; at * EPOCH + DAY <= last.end; at += 1) {
    if (asleep.has(at) === asleep.has(at + step)) same += 1;
    total += 1;
  }
  return total === 0 ? null : Math.round((200 * same) / total - 100);
}

/** How much bedtimes differ, in minutes (standard deviation). */
export function bedtimeSpread(nights: readonly Night[], today: string, days = 14): number | null {
  const recent = between(nights, addDays(today, 1 - days), today);
  if (recent.length < 4) return null;
  // Minutes after noon, so 23:30 and 00:30 are an hour apart.
  const times = recent.map(
    (night) => (((night.start / 60 + night.offsetMinutes - 12 * 60) % 1440) + 1440) % 1440,
  );
  const middle = average(times) ?? 0;
  return Math.round(Math.sqrt(sum(times.map((time) => (time - middle) ** 2)) / times.length));
}

/** Minutes short of the target over the last nights; sleeping longer repays at most half. */
export function sleepDebt(
  nights: readonly Night[],
  today: string,
  targetHours: number,
  days = 7,
): number {
  const over = between(nights, addDays(today, 1 - days), today).map(
    (night) => nightStats(night).asleep - targetHours * 60,
  );
  const short = -sum(over.filter((value) => value < 0));
  const extra = sum(over.filter((value) => value > 0));
  return Math.round(Math.max(0, short - Math.min(extra, short / 2)));
}
