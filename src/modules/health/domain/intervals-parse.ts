// intervals.icu's answers as our types. Every field is optional there, so each one is read alone: an
// odd value costs that value, never the whole sync.
import { addDays } from './days';
import type { Activity, ActivityDetails, Interval, Weight, Wellness } from './types';

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const number = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value : null;
const numbers = (value: unknown): number[] | undefined =>
  Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'number')
    ? value
    : undefined;

const detailFields = {
  calories: 'calories',
  elevation: 'total_elevation_gain',
  averageSpeed: 'average_speed',
  maxSpeed: 'max_speed',
  cadence: 'average_cadence',
  stride: 'average_stride',
  watts: 'icu_average_watts',
  normalizedWatts: 'icu_weighted_avg_watts',
  trimp: 'trimp',
  intensity: 'icu_intensity',
  efficiency: 'icu_efficiency_factor',
  decoupling: 'decoupling',
  fitness: 'icu_ctl',
  fatigue: 'icu_atl',
  restingHr: 'icu_resting_hr',
  thresholdHr: 'lthr',
  poolLength: 'pool_length',
  lengths: 'lengths',
  effort: 'icu_rpe',
  feel: 'feel',
  temperature: 'average_temp',
  laps: 'icu_lap_count',
} as const;

function detailsOf(row: Json): ActivityDetails {
  const details: ActivityDetails = {};
  for (const [key, field] of Object.entries(detailFields)) {
    const value = number(row[field]);
    if (value !== null) details[key as keyof typeof detailFields] = value;
  }
  const zoneSeconds = numbers(row['icu_hr_zone_times']);
  const zoneLimits = numbers(row['icu_hr_zones']);
  const description = text(row['description']);
  const device = text(row['device_name']);
  return {
    ...details,
    ...(zoneSeconds ? { zoneSeconds } : {}),
    ...(zoneLimits ? { zoneLimits } : {}),
    ...(description ? { description } : {}),
    ...(device ? { device } : {}),
  };
}

/** Null for what can't be used: no type or start, or a Strava workout, which comes without data. */
export function parseActivity(row: unknown): Activity | null {
  if (!isObject(row)) return null;
  const start = text(row['start_date_local']);
  const type = text(row['type']);
  const id = text(row['id']) ?? (number(row['id']) === null ? null : String(row['id']));
  if (!id || !type || !start || !/^\d{4}-\d{2}-\d{2}/.test(start)) return null;
  if (row['_note'] || String(row['source'] ?? '').toUpperCase() === 'STRAVA') return null;
  const seconds = number(row['moving_time']) ?? number(row['elapsed_time']) ?? 0;
  return {
    id,
    date: start.slice(0, 10),
    time: start.slice(11, 16),
    type,
    name: text(row['name']) ?? type,
    seconds,
    elapsedSeconds: number(row['elapsed_time']) ?? seconds,
    meters: number(row['distance']) ?? 0,
    averageHr: number(row['average_heartrate']),
    maxHr: number(row['max_heartrate']),
    load: number(row['icu_training_load']),
    details: detailsOf(row),
  };
}

export function parseActivities(rows: unknown): { activities: Activity[]; fromStrava: number } {
  const list = Array.isArray(rows) ? rows.filter(isObject) : [];
  return {
    activities: list.map(parseActivity).filter((activity) => activity !== null),
    fromStrava: list.filter(
      (row) => row['_note'] || String(row['source'] ?? '').toUpperCase() === 'STRAVA',
    ).length,
  };
}

export function parseWellness(rows: unknown): { wellness: Wellness[]; weights: Weight[] } {
  const wellness: Wellness[] = [];
  const weights: Weight[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!isObject(row)) continue;
    const date = text(row['id']);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const kg = number(row['weight']);
    if (kg !== null && kg > 0) weights.push({ date, kg, source: 'watch' });
    const day: Wellness = {
      date,
      hrv: number(row['hrv']),
      restingHr: number(row['restingHR']),
      sleepSeconds: number(row['sleepSecs']),
      sleepScore: number(row['sleepScore']),
      sleepingHr: number(row['avgSleepingHR']),
      steps: number(row['steps']),
      respiration: number(row['respiration']),
      oxygen: number(row['spO2']),
      stress: number(row['stress']),
    };
    const { date: _date, ...values } = day;
    if (Object.values(values).some((value) => value !== null)) wellness.push(day);
  }
  return { wellness, weights };
}

export function parseIntervals(answer: unknown): Interval[] {
  const rows = isObject(answer) ? answer['icu_intervals'] : null;
  return (Array.isArray(rows) ? rows : []).filter(isObject).map((row) => ({
    type: text(row['type']) ?? '',
    meters: number(row['distance']) ?? 0,
    seconds: number(row['moving_time']) ?? number(row['elapsed_time']) ?? 0,
    averageHr: number(row['average_heartrate']),
    maxHr: number(row['max_heartrate']),
  }));
}

export type RoutePoint = { lat: number; lng: number };

/** The GPS track, at most `most` points; null for a workout without one. */
export function parseRoute(answer: unknown, most = 800): RoutePoint[] | null {
  const stream = (Array.isArray(answer) ? answer : [])
    .filter(isObject)
    .find((entry) => entry['type'] === 'latlng');
  const lat = stream?.['data'];
  const lng = stream?.['data2'];
  if (!Array.isArray(lat) || !Array.isArray(lng)) return null;
  const points = lat.flatMap((value, index) => {
    const a = number(value);
    const b = number(lng[index]);
    return a === null || b === null || (a === 0 && b === 0) ? [] : [{ lat: a, lng: b }];
  });
  if (points.length < 2) return null;
  const step = Math.ceil(points.length / most);
  return points.filter((_, index) => index % step === 0 || index === points.length - 1);
}

/** How far back a sync reads: workouts, then recovery and weight. */
export const syncFrom = (today: string) => ({
  activities: addDays(today, -84),
  wellness: addDays(today, -180),
});
