// Garmin's official Personal API, read only, with a key the user makes at connect.garmin.com
// (Settings, Personal API key). The key buys a token for a day, kept in memory.
import { remote } from '@/lib/api';
import { readSecret } from '@/lib/secrets';
import { ServiceError } from '@/lib/service-error';

import { dayActivitiesPath } from './garmin-client';
import { minutesInWorkouts, parseIntensity } from '../domain/intensity-parse';
import type { IntensityDay } from '../domain/types';

const BASE = 'https://personal.connectapi.garmin.com';
const TOKEN = '/personalapitoken-service/personal-api/personal-api-key/token';

let token: { value: string; key: string; until: number } | null = null;

async function trade(key: string): Promise<string> {
  const { status, text } = await remote(`${BASE}${TOKEN}`, {
    method: 'POST',
    body: '',
    headers: { Authorization: `ApiKey ${key}` },
  });
  if (status === 401 || status === 403) {
    throw new ServiceError('Garmin refused the Personal API key. Make a new one.', true);
  }
  if (status === 429) throw new ServiceError('Garmin needs a few minutes. Try again soon.');
  const value = text.trim().replace(/^"|"$/g, '');
  if (status < 200 || status > 299 || !value) {
    throw new ServiceError(`Garmin gave no access (${status}).`);
  }
  token = { value, key, until: Date.now() + 20 * 3_600_000 };
  return value;
}

async function ask(path: string, key: string, again = true): Promise<unknown> {
  const value =
    token && token.key === key && token.until > Date.now() ? token.value : await trade(key);
  const { status, text } = await remote(`${BASE}${path}`, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${value}` },
  });
  if (status === 401 && again) {
    token = null;
    return ask(path, key, false);
  }
  // A day Garmin has nothing about is a 404 or an empty answer.
  if (status === 404 || status === 204 || text === '') return null;
  if (status < 200 || status > 299) throw new ServiceError(`Garmin didn’t answer (${status}).`);
  return JSON.parse(text) as unknown;
}

/** Checks a key before it is saved. */
export async function checkPersonalKey(key: string): Promise<void> {
  await trade(key.trim());
}

/** Intensity minutes of these days (oldest first); days without a summary are left out. */
export async function fetchIntensity(days: readonly string[]): Promise<IntensityDay[]> {
  const key = await readSecret('health.garmin-personal');
  const from = days[0];
  const to = days.at(-1);
  if (!key || !from || !to) return [];
  const inWorkouts = minutesInWorkouts(await ask(dayActivitiesPath(from, to, 100), key));
  const found: IntensityDay[] = [];
  for (const day of days) {
    const summary = await ask(`/usersummary-service/usersummary/daily?calendarDate=${day}`, key);
    const intensity = parseIntensity(day, summary, inWorkouts.get(day) ?? 0);
    if (intensity) found.push(intensity);
  }
  return found;
}
