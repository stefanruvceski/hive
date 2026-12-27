// Garmin Connect with the user's own account, signed in the way Garmin's phone app does: the
// password is sent to Garmin once and never kept; what stays, in the Keychain/Keystore, is a token
// that lasts about a year. There is no official way to write a workout's sets, so Garmin can change
// this at any time; every error says so plainly and nothing else in Health depends on it.
import { CryptoDigestAlgorithm, digest, getRandomBytes } from 'expo-crypto';

import { formBody, publicJson, remote, type RemoteAnswer } from '@/lib/api';
import { readSecret, writeSecret } from '@/lib/secrets';
import { ServiceError } from '@/lib/service-error';
import { number, object, text } from '@/utils/json';

import type { NameTrust } from '../domain/garmin-exercises';
import { type MergedSets, mergeSets, strengthActivityId } from '../domain/garmin-sets';
import { garminWorkout } from '../domain/garmin-workout';
import { oauthHeader, type OAuthKeys } from '../domain/oauth1';
import type { Session } from '../domain/types';

const SSO = 'https://sso.garmin.com/sso';
const API = 'https://connectapi.garmin.com';
/** Garmin's own app credentials, published for the open-source clients. */
const CONSUMER = 'https://thegarth.s3.amazonaws.com/oauth_consumer.json';
const APP_AGENT = 'com.garmin.android.apps.connectmobile';
const BROWSER_AGENT =
  'Mozilla/5.0 (Linux; Android 16; Pixel 10 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36';

type Saved = {
  account: string;
  token: string;
  tokenSecret: string;
  mfaToken: string | null;
  consumerKey: string;
  consumerSecret: string;
};

/** Lasts about an hour, so it is only kept in memory. */
let access: { token: string; until: number; signIn: string } | null = null;

/** The stored sign-in; one that can't be read counts as none, so signing in again repairs it. */
async function savedSignIn(): Promise<Saved | null> {
  let entry;
  try {
    entry = object(JSON.parse((await readSecret('health.garmin')) ?? 'null'));
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
  const account = text(entry['account']);
  const token = text(entry['token']);
  const tokenSecret = text(entry['tokenSecret']);
  const consumerKey = text(entry['consumerKey']);
  const consumerSecret = text(entry['consumerSecret']);
  if (!account || !token || !tokenSecret || !consumerKey || !consumerSecret) return null;
  const mfaToken = text(entry['mfaToken']);
  return { account, token, tokenSecret, mfaToken, consumerKey, consumerSecret };
}

async function saved(): Promise<Saved> {
  const entry = await savedSignIn();
  if (!entry) throw new ServiceError('Sign in to Garmin in Health settings first.', true);
  return entry;
}

// ---------------------------------------------------------------- signing in

const embed = { id: 'gauth-widget', embedWidget: 'true', gauthHost: SSO };
const page = `${SSO}/embed`;
const signinQuery = formBody({
  ...embed,
  gauthHost: page,
  service: page,
  source: page,
  redirectAfterAccountLoginUrl: page,
  redirectAfterAccountCreationUrl: page,
});

let referer: string | null = null;

async function browse(url: string, form?: Record<string, string>): Promise<string> {
  const { status, text: html } = await remote(url, {
    method: form ? 'POST' : 'GET',
    ...(form ? { body: form } : {}),
    cookies: true,
    headers: { 'User-Agent': BROWSER_AGENT, ...(referer ? { Referer: referer } : {}) },
  });
  if (status === 429) {
    throw new ServiceError('Garmin is limiting sign-ins right now. Try again in an hour.');
  }
  if (status < 200 || status > 299) {
    throw new ServiceError(`Garmin’s sign-in failed (${status}). Try again later.`);
  }
  referer = url;
  return html;
}

const titleOf = (html: string) => /<title>(.+?)<\/title>/.exec(html)?.[1] ?? '';

function formToken(html: string): string {
  const token = /name="_csrf"\s+value="(.+?)"/.exec(html)?.[1];
  if (!token) throw new ServiceError('Garmin changed its sign-in page. Hive needs an update.');
  return token;
}

/** `code`: Garmin asks for the code it sent (or the authenticator's); call `sendGarminCode`. */
export type SignInStep = { step: 'done' } | { step: 'code'; formToken: string };

export async function signInToGarmin(account: string, password: string): Promise<SignInStep> {
  referer = null;
  // A cookie left from before would sign in the previous account.
  await browse(`${SSO}/logout`).catch(() => '');
  await browse(`${SSO}/embed?${formBody(embed)}`);
  const url = `${SSO}/signin?${signinQuery}`;
  const html = await browse(url, {
    username: account.trim(),
    password,
    embed: 'true',
    _csrf: formToken(await browse(url)),
  });
  const title = titleOf(html);
  if (title.includes('MFA')) return { step: 'code', formToken: formToken(html) };
  if (title === 'Success') {
    await finishSignIn(html, account);
    return { step: 'done' };
  }
  if (html.toLowerCase().includes('locked')) {
    throw new ServiceError('Garmin locked the account after too many tries. Wait, then try again.');
  }
  throw new ServiceError('Garmin says the e-mail or password is wrong.');
}

export async function sendGarminCode(account: string, code: string, token: string): Promise<void> {
  const html = await browse(`${SSO}/verifyMFA/loginEnterMfaCode?${signinQuery}`, {
    'mfa-code': code.trim(),
    embed: 'true',
    _csrf: token,
    fromPage: 'setupEnterMfaCode',
  });
  if (titleOf(html) !== 'Success') throw new ServiceError('That code didn’t work. Try a new one.');
  await finishSignIn(html, account);
}

async function finishSignIn(html: string, account: string): Promise<void> {
  const ticket = /embed\?ticket=([^"]+)"/.exec(html)?.[1];
  if (!ticket) throw new ServiceError('Garmin changed its sign-in page. Hive needs an update.');
  const consumer = object(await publicJson<unknown>(CONSUMER));
  const consumerKey = text(consumer['consumer_key']);
  const consumerSecret = text(consumer['consumer_secret']);
  if (!consumerKey || !consumerSecret) {
    throw new ServiceError('Garmin’s sign-in can’t be prepared right now. Try again later.');
  }
  const keys = { consumerKey, consumerSecret };
  const query = formBody({ ticket, 'login-url': page, 'accepts-mfa-tokens': 'true' });
  const answer = await signed('GET', `${API}/oauth-service/oauth/preauthorized?${query}`, keys);
  const fields = new Map(
    answer.split('&').map((field) => {
      const [name = '', value = ''] = field.split('=');
      return [name, decodeURIComponent(value)] as const;
    }),
  );
  const token = fields.get('oauth_token');
  const tokenSecret = fields.get('oauth_token_secret');
  if (!token || !tokenSecret)
    throw new ServiceError('Garmin didn’t finish the sign-in. Try again.');
  const entry: Saved = {
    ...keys,
    account: account.trim(),
    token,
    tokenSecret,
    mfaToken: fields.get('mfa_token') ?? null,
  };
  access = null;
  unscheduled.clear();
  await newAccess(entry);
  await writeSecret('health.garmin', JSON.stringify(entry));
}

export async function signOutOfGarmin(): Promise<void> {
  access = null;
  unscheduled.clear();
  await writeSecret('health.garmin', null);
  // The sign-in page keeps cookies of its own; offline, the next sign-in clears them.
  await browse(`${SSO}/logout`).catch(() => '');
}

export const garminAccount = async (): Promise<string | null> =>
  (await savedSignIn())?.account ?? null;

// ---------------------------------------------------------------- tokens

const sha1 = async (bytes: Uint8Array) =>
  new Uint8Array(await digest(CryptoDigestAlgorithm.SHA1, bytes as Uint8Array<ArrayBuffer>));

async function signed(
  method: 'GET' | 'POST',
  url: string,
  keys: OAuthKeys,
  form?: Record<string, string>,
): Promise<string> {
  const nonce = [...getRandomBytes(16)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const stamp = { nonce, seconds: Math.floor(Date.now() / 1000) };
  const authorization = await oauthHeader(
    { method, url, ...(form ? { form } : {}) },
    keys,
    stamp,
    sha1,
  );
  const { status, text: answer } = await remote(url, {
    method,
    ...(method === 'POST' ? { body: form ?? {} } : {}),
    headers: { Authorization: authorization, 'User-Agent': APP_AGENT },
  });
  if (status === 401) {
    throw new ServiceError('The Garmin sign-in ran out. Sign in again in Health settings.', true);
  }
  if (status < 200 || status > 299)
    throw new ServiceError(`Garmin refused the sign-in (${status}).`);
  return answer;
}

async function newAccess(entry: Saved): Promise<string> {
  const body = await signed(
    'POST',
    `${API}/oauth-service/oauth/exchange/user/2.0`,
    entry,
    entry.mfaToken ? { mfa_token: entry.mfaToken } : {},
  );
  const answer = object(JSON.parse(body));
  const token = text(answer['access_token']);
  if (!token) throw new ServiceError('Garmin didn’t finish the sign-in. Try again.');
  access = {
    token,
    signIn: entry.token,
    until: Date.now() + ((number(answer['expires_in']) ?? 3600) - 120) * 1000,
  };
  return token;
}

async function call(
  method: 'GET' | 'POST' | 'PUT',
  path: string,
  body?: unknown,
  again = true,
): Promise<RemoteAnswer> {
  // Read every time: after "delete everything" or a sign-out no token in memory may still work.
  const entry = await saved();
  const token =
    access && access.signIn === entry.token && access.until > Date.now()
      ? access.token
      : await newAccess(entry);
  const answer = await remote(`${API}${path}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    headers: {
      Authorization: `Bearer ${token}`,
      'User-Agent': APP_AGENT,
      NK: 'NT',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
  });
  if (answer.status !== 401) return answer;
  access = null;
  if (again) return call(method, path, body, false);
  throw new ServiceError('The Garmin sign-in ran out. Sign in again in Health settings.', true);
}

function read(answer: RemoteAnswer, what: string): unknown {
  if (answer.status < 200 || answer.status > 299) {
    throw new ServiceError(`Garmin didn’t give ${what} (${answer.status}).`);
  }
  return answer.text === '' ? null : (JSON.parse(answer.text) as unknown);
}

/** One exercise name Garmin doesn't know makes it refuse everything, so less exact ones follow. */
async function withNames<T>(send: (trust: NameTrust) => Promise<RemoteAnswer & { value: T }>) {
  const attempts: readonly NameTrust[] = ['published', 'proven', 'none'];
  let status = 0;
  for (const trust of attempts) {
    const answer = await send(trust);
    if (answer.status >= 200 && answer.status < 300) return answer;
    status = answer.status;
    if (status < 400 || status >= 500 || status === 429) break;
  }
  throw new ServiceError(`Garmin didn’t take the workout (${status}). Nothing was changed.`);
}

// ---------------------------------------------------------------- what Health does with it

export const dayActivitiesPath = (from: string, to: string, limit = 20) =>
  `/activitylist-service/activities/search/activities?startDate=${from}&endDate=${to}&limit=${limit}`;

/**
 * Copies the ticked sets into the strength activity the watch recorded that day. Null while Garmin
 * has no such activity: the watch has not synced yet.
 */
export async function copySetsToWatch(session: Session): Promise<MergedSets | null> {
  const list = read(
    await call('GET', dayActivitiesPath(session.date, session.date)),
    'the workouts',
  );
  const id = strengthActivityId(list);
  if (id === null) return null;
  const path = `/activity-service/activity/${id}/exerciseSets`;
  const watch = read(await call('GET', path), 'the watch’s sets');
  const { value } = await withNames(async (trust) => {
    const merged = mergeSets(watch, id, session, trust);
    return { ...(await call('PUT', path, merged.body)), value: merged };
  });
  return value;
}

/** Workouts Garmin has made but not put on a day yet, by what is in them: a retry goes on there. */
const unscheduled = new Map<string, number>();
/** The ones being sent right now: a second tap waits for the first instead of making another. */
const sending = new Map<string, Promise<void>>();

/** Puts a planned workout on the watch's calendar for its day. */
export function sendWorkoutToWatch(session: Session, restSeconds: number): Promise<void> {
  const key = JSON.stringify([session.date, garminWorkout(session, restSeconds)]);
  const going = sending.get(key);
  if (going) return going;
  const sent = schedule(key, session, restSeconds).finally(() => sending.delete(key));
  sending.set(key, sent);
  return sent;
}

async function schedule(key: string, session: Session, restSeconds: number): Promise<void> {
  const id = unscheduled.get(key) ?? (await createWorkout(session, restSeconds));
  unscheduled.set(key, id);
  const answer = await call('POST', `/workout-service/schedule/${id}`, { date: session.date });
  // Deleted in Garmin Connect meanwhile: the next try makes a new one.
  if (answer.status === 404) unscheduled.delete(key);
  read(answer, 'the workout a day');
  unscheduled.delete(key);
}

async function createWorkout(session: Session, restSeconds: number): Promise<number> {
  const created = await withNames(async (trust) => ({
    ...(await call('POST', '/workout-service/workout', garminWorkout(session, restSeconds, trust))),
    value: null,
  }));
  const id = number(object(JSON.parse(created.text))['workoutId']);
  if (id === null) throw new ServiceError('Garmin didn’t confirm the workout.');
  return id;
}
