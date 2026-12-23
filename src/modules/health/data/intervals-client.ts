// The only place in Health that calls intervals.icu, with the user's own API key.
import { remote, type RemoteRequest } from '@/lib/api';
import { readSecret } from '@/lib/secrets';

import { ServiceError } from './service-error';
import { addDays } from '../domain/days';
import {
  parseActivities,
  parseIntervals,
  parseRoute,
  parseWellness,
  syncFrom,
} from '../domain/intervals-parse';

const BASE = 'https://intervals.icu/api/v1';

/** The athlete id goes into the address, so only its real shape does ("0" = the key's owner). */
const athletePath = (athlete: string) => {
  const id = athlete.trim();
  return /^i?\d{1,12}$/.test(id) ? `/athlete/${id}` : '/athlete/0';
};

async function ask(path: string, key: string, request: RemoteRequest = {}): Promise<unknown> {
  const { status, text } = await remote(`${BASE}${path}`, {
    ...request,
    headers: {
      Accept: 'application/json',
      Authorization: `Basic ${btoa(`API_KEY:${key}`)}`,
      ...request.headers,
    },
  });
  if (status === 401 || status === 403) {
    throw new ServiceError('intervals.icu refused the key. Check it in Health settings.', true);
  }
  if (status === 404) throw new ServiceError('intervals.icu has nothing there.');
  if (status === 429) throw new ServiceError('intervals.icu needs a minute. Try again soon.');
  if (status < 200 || status > 299) throw new ServiceError(`intervals.icu failed (${status}).`);
  return text === '' ? null : (JSON.parse(text) as unknown);
}

async function savedKey(): Promise<string> {
  const key = await readSecret('health.intervals');
  if (!key) throw new ServiceError('Connect intervals.icu in Health settings first.', true);
  return key;
}

/** Checks a key before it is saved; resolves with the athlete's name. */
export async function checkIntervalsKey(key: string, athlete: string): Promise<string> {
  const answer = (await ask(athletePath(athlete), key.trim())) as { name?: unknown } | null;
  return typeof answer?.name === 'string' ? answer.name : 'Connected';
}

/** Workouts, recovery and weight of the last months. */
export async function fetchIntervals(athlete: string, today: string) {
  const key = await savedKey();
  const from = syncFrom(today);
  const base = athletePath(athlete);
  const [activities, wellness] = await Promise.all([
    ask(`${base}/activities?oldest=${from.activities}&newest=${addDays(today, 1)}`, key),
    ask(`${base}/wellness?oldest=${from.wellness}&newest=${today}`, key),
  ]);
  return { ...parseActivities(activities), ...parseWellness(wellness), since: from.activities };
}

const activityPath = (id: string) => `/activity/${encodeURIComponent(id)}`;

export const fetchReps = async (activityId: string) =>
  parseIntervals(await ask(`${activityPath(activityId)}/intervals`, await savedKey()));

export const fetchRoute = async (activityId: string) =>
  parseRoute(await ask(`${activityPath(activityId)}/streams.json?types=latlng`, await savedKey()));

export async function sendWeight(athlete: string, date: string, kg: number): Promise<void> {
  await ask(`${athletePath(athlete)}/wellness/${date}`, await savedKey(), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ weight: Math.round(kg * 100) / 100 }),
  });
}
