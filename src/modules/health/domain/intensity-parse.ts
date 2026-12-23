// Garmin's intensity minutes, from its daily summary and its list of workouts.
import { sum } from './numbers';
import type { IntensityDay } from './types';

type Json = Record<string, unknown>;

const number = (row: Json, key: string): number | null => {
  const value = row[key];
  return typeof value === 'number' ? value : null;
};

/** Null when Garmin has no summary of the day yet. */
export function parseIntensity(
  date: string,
  summary: unknown,
  inWorkouts: number,
): IntensityDay | null {
  if (typeof summary !== 'object' || summary === null) return null;
  const moderate = number(summary as Json, 'moderateIntensityMinutes');
  if (moderate === null) return null;
  const vigorous = number(summary as Json, 'vigorousIntensityMinutes') ?? 0;
  return {
    date,
    moderate: Math.round(moderate),
    vigorous: Math.round(vigorous),
    inWorkouts: Math.round(inWorkouts),
  };
}

/** Intensity minutes of each day's workouts; one without them counts its whole time. */
export function minutesInWorkouts(list: unknown): Map<string, number> {
  const days = new Map<string, number>();
  for (const row of Array.isArray(list) ? (list as Json[]) : []) {
    const start = row['startTimeLocal'];
    if (typeof start !== 'string') continue;
    const date = start.slice(0, 10);
    const moderate = number(row, 'moderateIntensityMinutes');
    const vigorous = number(row, 'vigorousIntensityMinutes');
    const minutes =
      moderate === null && vigorous === null
        ? (number(row, 'movingDuration') ?? number(row, 'duration') ?? 0) / 60
        : sum([moderate ?? 0, vigorous ?? 0]);
    days.set(date, (days.get(date) ?? 0) + minutes);
  }
  return days;
}
