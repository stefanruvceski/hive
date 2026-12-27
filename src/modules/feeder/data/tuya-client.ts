// The only file that talks to Tuya: its cloud, straight from the phone, with the user's own Tuya
// login. The sign-in is the one Home Assistant uses; Tuya offers no official one for other apps and
// can stop it at any time, so every failure says so and nothing else depends on it (ADR 0007).
//
// Tuya puts the user code, the QR token and the refresh token in the address of a request, and
// `remote()` names the address in its errors. So nothing `remote()` throws leaves this file:
// `ask()` turns every failure into a `TuyaError`, which has neither an address nor an answer in it.
import { randomUUID } from 'expo-crypto';

import { remote, type RemoteRequest } from '@/lib/api';
import { readSecret, writeSecret } from '@/lib/secrets';
import { ServiceError } from '@/lib/service-error';
import { type Json, number, object, objects, text } from '@/utils/json';

import { newNonce, phoneCrypto } from './phone-crypto';
import { decrypt, encrypt, requestKeys, sign } from '../domain/tuya-crypto';

const LOGIN = 'https://apigw.iotbing.com/v1.0/m/life/home-assistant/qrcode/tokens';
/** Home Assistant's public client, published in its source. */
const CLIENT_ID = 'HA_3y9q4ak7g4ephrvke';
const SCHEMA = 'haauthorize';
/** Where a sign-in may send the app: a token goes nowhere else. */
const HOSTS: ReadonlySet<string> = new Set(['apigw.tuyaeu.com']);
/** Tuya's category of pet feeders. */
const FEEDER = 'cwwsq';

const TIMEOUT_MS = 15_000;
/** A token is renewed when it has less than this left. */
const RENEW_BEFORE_MS = 60_000;

/**
 * - `sign-in`: the login is missing or no longer works.
 * - `no-answer`: the request may or may not have arrived.
 * - `refused`: Tuya answered that it did not do it.
 * - `unreadable`: it answered with something Hive can't use.
 */
export type TuyaProblem = 'sign-in' | 'no-answer' | 'refused' | 'unreadable';

export class TuyaError extends ServiceError {
  constructor(
    message: string,
    public readonly problem: TuyaProblem,
    /** Tuya's own code, when it gave one. */
    public readonly code = '',
  ) {
    super(message, problem === 'sign-in');
    this.name = 'TuyaError';
  }
}

const signInAgain = () => new TuyaError('Sign in to Tuya again.', 'sign-in');

type Saved = {
  endpoint: string;
  accessToken: string;
  refreshToken: string;
  /** On the phone's own clock, so a wrong one does no harm. */
  until: number;
  terminalId: string;
  /** Null until the user chose a feeder. */
  device: { id: string; maxPortions: number } | null;
};

async function savedLogin(): Promise<Saved | null> {
  let entry: Json;
  try {
    entry = object(JSON.parse((await readSecret('feeder.tuya')) ?? 'null'));
  } catch (error) {
    // One that can't be read counts as none, so signing in again repairs it.
    if (error instanceof SyntaxError) return null;
    throw error;
  }
  const [endpoint, accessToken, refreshToken] = [
    text(entry['endpoint']),
    text(entry['accessToken']),
    text(entry['refreshToken']),
  ];
  if (!endpoint || !accessToken || !refreshToken) return null;
  const device = object(entry['device']);
  const [id, maxPortions] = [text(device['id']), number(device['maxPortions'])];
  return {
    endpoint,
    accessToken,
    refreshToken,
    until: number(entry['until']) ?? 0,
    terminalId: text(entry['terminalId']) ?? '',
    device: id && maxPortions ? { id, maxPortions } : null,
  };
}

const save = (login: Saved) => writeSecret('feeder.tuya', JSON.stringify(login));

/** Sends a request and reads its JSON; every failure is a `TuyaError` without the address. */
async function ask(url: string, request: RemoteRequest): Promise<Json> {
  let answer;
  try {
    answer = await remote(url, { ...request, timeoutMs: TIMEOUT_MS });
  } catch {
    // Not passed on as `cause` either: the log follows it, and it holds the address.
    throw new TuyaError('Can’t reach Tuya. Check your connection.', 'no-answer');
  }
  // A gateway's own error says nothing about whether the request went through.
  if (answer.status >= 500) throw new TuyaError('Tuya has a problem right now.', 'no-answer');
  try {
    return object(JSON.parse(answer.text));
  } catch {
    throw new TuyaError('Tuya sent an answer Hive can’t read.', 'unreadable');
  }
}

/** Tuya's own code for what went wrong; its text stays here, because it may name the device. */
const codeOf = (answer: Json): string => {
  const code = String(answer['code'] ?? '');
  return /^[A-Za-z0-9_]{1,20}$/.test(code) ? code : '';
};

function refused(message: string, answer: Json): TuyaError {
  const code = codeOf(answer);
  return new TuyaError(`${message}${code && ` (${code})`}.`, 'refused', code);
}

/** A wrong device or address: a new token changes nothing about it. */
const NOT_THE_TOKEN: ReadonlySet<string> = new Set(['1106', '1108']);

// ---------------------------------------------------------------- signing in

/** The sign-in going on, in memory only: neither code belongs in the query cache. */
let pending: { userCode: string; token: string; startedAt: number } | null = null;
/** How long the app waits for the user to confirm. */
export const LOGIN_WAIT_MS = 5 * 60_000;
/** Tuya's answer while the user has not confirmed yet. */
const WAITING = 'E0020003';

const loginQuery = (userCode: string) =>
  `clientid=${CLIENT_ID}&usercode=${encodeURIComponent(userCode)}`;

/** Asks for a sign-in and resolves with the text of the QR code to scan in the Tuya app. */
export async function startLogin(userCode: string): Promise<string> {
  const code = userCode.trim();
  const answer = await ask(`${LOGIN}?${loginQuery(code)}&schema=${SCHEMA}`, { method: 'POST' });
  const token = text(object(answer['result'])['qrcode']);
  if (answer['success'] !== true || !token) {
    throw refused('Tuya didn’t accept that user code', answer);
  }
  pending = { userCode: code, token, startedAt: Date.now() };
  return `tuyaSmart--qrLogin?token=${token}`;
}

export const stopLogin = (): void => {
  pending = null;
};

export type LoginState = 'waiting' | 'expired' | 'done';

/** Whether the user confirmed in the Tuya app; when they did, the login is saved. */
export async function checkLogin(): Promise<LoginState> {
  const login = pending;
  if (!login) return 'expired';
  const url = `${LOGIN}/${encodeURIComponent(login.token)}?${loginQuery(login.userCode)}`;
  const answer = await ask(url, {});
  // Another code was asked for meanwhile, or the screen closed.
  if (pending !== login) return 'waiting';
  if (answer['success'] !== true) {
    const late = Date.now() - login.startedAt > LOGIN_WAIT_MS;
    if (answer['code'] === WAITING && !late) return 'waiting';
    pending = null;
    return 'expired';
  }
  const result = object(answer['result']);
  const [accessToken, refreshToken] = [text(result['access_token']), text(result['refresh_token'])];
  const endpoint = allowedEndpoint(result['endpoint']);
  const seconds = number(result['expire_time']);
  if (!accessToken || !refreshToken || !seconds) {
    throw new TuyaError('Tuya didn’t finish the sign-in. Try again.', 'unreadable');
  }
  await save({
    endpoint,
    accessToken,
    refreshToken,
    until: Date.now() + seconds * 1000,
    terminalId: text(result['terminal_id']) ?? '',
    device: null,
  });
  pending = null;
  return 'done';
}

function allowedEndpoint(value: unknown): string {
  let url: URL;
  try {
    url = new URL(text(value) ?? '');
  } catch {
    throw new TuyaError('Tuya didn’t finish the sign-in. Try again.', 'unreadable');
  }
  if (url.protocol !== 'https:' || !HOSTS.has(url.host)) {
    throw new TuyaError(
      'This Tuya account is in a region Hive doesn’t know yet. Nothing was saved.',
      'refused',
    );
  }
  return url.origin;
}

// ---------------------------------------------------------------- signed requests

type Call = { method: 'GET' | 'POST'; path: string; query?: object; body?: object };

/** One signed request with the tokens it is given: an answer's `result`, decrypted, and its time. */
async function signed(login: Saved, { method, path, query, body }: Call): Promise<unknown> {
  const requestId = randomUUID();
  const { hashKey, secret } = await requestKeys(requestId, login.refreshToken, phoneCrypto);
  const seal = (value: object | undefined) =>
    value ? encrypt(value, secret, newNonce(), phoneCrypto) : '';
  const [sealedQuery, sealedBody] = [await seal(query), await seal(body)];
  const time = String(Date.now());
  const signature = await sign(
    {
      clientId: CLIENT_ID,
      requestId,
      time,
      accessToken: login.accessToken,
      query: sealedQuery,
      body: sealedBody,
    },
    hashKey,
    phoneCrypto,
  );
  const search = sealedQuery ? `?encdata=${encodeURIComponent(sealedQuery)}` : '';
  const answer = await ask(`${login.endpoint}${path}${search}`, {
    method,
    headers: {
      'X-appKey': CLIENT_ID,
      'X-requestId': requestId,
      'X-sid': '',
      'X-time': time,
      'X-token': login.accessToken,
      'X-sign': signature,
      ...(sealedBody ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(sealedBody ? { body: JSON.stringify({ encdata: sealedBody }) } : {}),
  });
  if (answer['success'] !== true) throw refused('Tuya refused this', answer);
  const result = answer['result'];
  if (typeof result !== 'string' || result === '') return result ?? null;
  let plain: string;
  try {
    plain = await decrypt(result, secret, phoneCrypto);
  } catch {
    throw new TuyaError('Tuya sent an answer Hive can’t read.', 'unreadable');
  }
  try {
    return JSON.parse(plain) as unknown;
  } catch {
    // Some answers are a plain word.
    return plain;
  }
}

/** The renewal going on: the refresh token changes with it, so there is never a second one. */
let renewing: Promise<Saved> | null = null;

async function renew(login: Saved): Promise<Saved> {
  let result: Json;
  try {
    result = object(
      await signed(login, { method: 'GET', path: `/v1.0/m/token/${login.refreshToken}` }),
    );
  } catch (error) {
    if (error instanceof TuyaError && error.problem === 'refused') throw signInAgain();
    throw error;
  }
  const [accessToken, refreshToken] = [text(result['accessToken']), text(result['refreshToken'])];
  const seconds = number(result['expireTime']);
  if (!accessToken || !refreshToken || !seconds) throw signInAgain();
  // Signed out, or another account signed in, while this was on its way: that stays so.
  const now = await savedLogin();
  if (now?.refreshToken !== login.refreshToken) throw signInAgain();
  const renewed = { ...now, accessToken, refreshToken, until: Date.now() + seconds * 1000 };
  // Kept before it is used: the old pair no longer works.
  await save(renewed);
  return renewed;
}

function renewOnce(login: Saved): Promise<Saved> {
  renewing ??= renew(login).finally(() => {
    renewing = null;
  });
  return renewing;
}

/** The login, renewed when it is about to run out. Read every time: after "delete everything" no
 * token in memory may still work. */
async function freshLogin(): Promise<Saved> {
  if (renewing) return renewing;
  const login = await savedLogin();
  if (!login) throw signInAgain();
  return login.until - RENEW_BEFORE_MS > Date.now() ? login : renewOnce(login);
}

/**
 * Asks for something without changing anything. A refusal may mean that Tuya ended the token early
 * (its code for that is not known), so the token is renewed and the question asked once more.
 */
async function get(path: string, query?: object): Promise<unknown> {
  const login = await freshLogin();
  const call: Call = { method: 'GET', path, ...(query ? { query } : {}) };
  try {
    return await signed(login, call);
  } catch (error) {
    if (!(error instanceof TuyaError) || error.problem !== 'refused') throw error;
    if (NOT_THE_TOKEN.has(error.code)) throw error;
    const current = await savedLogin();
    if (!current) throw signInAgain();
    const next =
      current.refreshToken === login.refreshToken ? await renewOnce(login) : await freshLogin();
    return signed(next, call);
  }
}

// ---------------------------------------------------------------- what the feeder module does with it

export type AccountState = 'out' | 'choose' | 'ready';

export async function accountState(): Promise<AccountState> {
  const login = await savedLogin();
  if (!login) return 'out';
  return login.device ? 'ready' : 'choose';
}

/** The feeders found last; screens get their place in this list, never their ID. */
let found: { id: string }[] = [];

export type FoundFeeder = { place: number; name: string; online: boolean };

/** Every pet feeder in every home of the account. */
export async function findFeeders(): Promise<FoundFeeder[]> {
  const homes = objects(await get('/v1.0/m/life/users/homes'));
  const lists = await Promise.all(
    homes
      .map((home) => home['ownerId'])
      .filter((id) => typeof id === 'string' || typeof id === 'number')
      .map((id) => get('/v1.0/m/life/ha/home/devices', { homeId: String(id) })),
  );
  const feeders = lists
    .flatMap(objects)
    .filter((device) => device['category'] === FEEDER)
    .flatMap((device) => {
      const id = text(device['id']);
      return id
        ? [{ id, name: text(device['name']) ?? 'Pet feeder', online: device['online'] === true }]
        : [];
    });
  found = feeders.map(({ id }) => ({ id }));
  return feeders.map(({ name, online }, place) => ({ place, name, online }));
}

/** The most portions `manual_feed` takes, from the feeder's own specification. */
function mostPortions(specification: unknown): number {
  const feed = objects(object(specification)['functions']).find(
    (entry) => entry['code'] === 'manual_feed',
  );
  let max: number | null = null;
  try {
    max = number(object(JSON.parse(text(feed?.['values']) ?? 'null'))['max']);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  // One byte in the schedule; without a range Hive must not send any amount.
  if (max === null || max < 1 || max > 255) {
    throw new TuyaError('Hive can’t read how much this feeder can give.', 'unreadable');
  }
  return Math.floor(max);
}

export async function chooseFeeder(place: number): Promise<void> {
  const id = found[place]?.id;
  if (!id) throw new TuyaError('That feeder is no longer there. Try again.', 'refused');
  const maxPortions = mostPortions(
    await get(`/v1.1/m/life/${encodeURIComponent(id)}/specifications`),
  );
  const login = await savedLogin();
  if (!login) throw signInAgain();
  await save({ ...login, device: { id, maxPortions } });
}

/** What the feeder says about itself. Nothing else of the answer (its key, address, place) is kept. */
export type FeederAnswer = {
  name: string;
  productId: string;
  online: boolean;
  activity: string | null;
  report: number | null;
  lastManual: number | null;
  /** The schedule as it came; null when the answer has none. */
  plan: string | null;
  maxPortions: number;
};

async function chosen(): Promise<NonNullable<Saved['device']>> {
  const device = (await savedLogin())?.device;
  if (!device) throw signInAgain();
  return device;
}

export async function fetchFeeder(): Promise<FeederAnswer> {
  const { id, maxPortions } = await chosen();
  const answer = await get('/v1.0/m/life/ha/devices/detail', { devIds: id });
  // Signed out, or another feeder chosen, while this was on its way: the answer is nobody's.
  if ((await savedLogin())?.device?.id !== id) throw signInAgain();
  const device = objects(answer).find((entry) => entry['id'] === id);
  if (!device) {
    throw new TuyaError(
      'Tuya no longer shows this feeder. Is it still in the Tuya app?',
      'refused',
    );
  }
  const status = new Map(
    objects(device['status']).map((entry) => [entry['code'], entry['value']] as const),
  );
  // An empty text is a schedule without meals; a missing one is not a schedule.
  const plan = status.get('meal_plan');
  return {
    name: text(device['name']) ?? 'Pet feeder',
    productId: text(device['product_id']) ?? '',
    online: device['online'] === true,
    activity: text(status.get('feed_state')),
    report: number(status.get('feed_report')),
    lastManual: number(status.get('manual_feed')),
    plan: typeof plan === 'string' ? plan : null,
    maxPortions,
  };
}

export type FeederCommand =
  | { code: 'manual_feed'; value: number }
  | { code: 'meal_plan'; value: string }
  | { code: 'factory_reset'; value: true };

/**
 * Sends one command, once. Never repeated here or by a caller: after `no-answer` it may have
 * arrived, and food can't be taken back.
 */
export async function sendCommand(command: FeederCommand): Promise<void> {
  const { id } = await chosen();
  const login = await freshLogin().catch((error: unknown) => {
    // The command itself has not left yet.
    if (error instanceof TuyaError && error.problem === 'no-answer') {
      throw new TuyaError('Can’t reach Tuya. Nothing was sent.', 'refused');
    }
    throw error;
  });
  await signed(login, {
    method: 'POST',
    path: `/v1.1/m/thing/${encodeURIComponent(id)}/commands`,
    body: { commands: [command] },
  });
}

/** Forgets the login on the phone, whatever Tuya answers. */
export async function signOut(): Promise<void> {
  pending = null;
  found = [];
  try {
    const login = await savedLogin();
    if (login) {
      await signed(login, {
        method: 'POST',
        path: '/v1.0/m/token/terminal/expire',
        body: { accessToken: login.accessToken, terminalId: login.terminalId },
      });
    }
  } catch (error) {
    // Offline: Tuya ends the token by itself after a while.
    if (!(error instanceof TuyaError)) throw error;
  } finally {
    await writeSecret('feeder.tuya', null);
  }
}
