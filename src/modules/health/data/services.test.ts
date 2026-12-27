import { getItemAsync } from 'expo-secure-store';

import { writeSecret } from '@/lib/secrets';
import { serviceMessage } from '@/lib/service-error';
import { hmac as hmacSha1 } from '@/utils/hmac';

import { askCoach, pickModel } from './coach-client';
import {
  copySetsToWatch,
  garminAccount,
  sendGarminCode,
  sendWorkoutToWatch,
  signInToGarmin,
  signOutOfGarmin,
} from './garmin-client';
import { fetchIntensity } from './garmin-personal';
import { checkIntervalsKey, fetchIntervals, sendWeight } from './intervals-client';
import { oauthHeader } from '../domain/oauth1';
import { exercise, session } from '../domain/test-data';

type NodeCrypto = {
  createHash: (name: string) => { update: (bytes: Uint8Array) => { digest: () => Uint8Array } };
};
// Node's own SHA-1 in place of the phone's (the app has no Node types).
const mockSha1 = (bytes: Uint8Array) =>
  new Uint8Array(
    jest.requireActual<NodeCrypto>('node:crypto').createHash('sha1').update(bytes).digest(),
  );

jest.mock('expo-secure-store', () => {
  const kept = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => kept.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => void kept.set(key, value)),
    deleteItemAsync: jest.fn(async (key: string) => void kept.delete(key)),
  };
});
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA1: 'sha1' },
  getRandomBytes: (count: number) => new Uint8Array(count).fill(7),
  digest: async (_algorithm: string, bytes: Uint8Array) => mockSha1(bytes).buffer,
}));

type Call = { method: string; path: string; headers: Record<string, string>; body: string };
type Answer = { status?: number; text?: string; json?: unknown };

const calls: Call[] = [];
let answers: (call: Call) => Answer;

beforeEach(() => {
  calls.length = 0;
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    const call: Call = {
      method: init.method ?? 'GET',
      path: url.replace(/^https:\/\//, ''),
      headers: init.headers as Record<string, string>,
      body: typeof init.body === 'string' ? init.body : '',
    };
    calls.push(call);
    const { status = 200, text, json } = answers(call);
    return {
      status,
      ok: status >= 200 && status < 300,
      url,
      headers: new Headers(),
      text: async () => text ?? JSON.stringify(json ?? null),
    } as Response;
  }) as unknown as typeof fetch;
});

const signinPage = '<title>Sign in</title><input name="_csrf"  value="abc" />';
const success = '<title>Success</title><a href="x/embed?ticket=ST-1"></a>';

/** Garmin as far as Hive knows it. */
function garmin(options: { login?: string; refuseNames?: boolean; watch?: unknown } = {}) {
  let names = 0;
  return ({ method, path, body }: Call): Answer => {
    if (path.includes('/sso/logout')) return { text: '' };
    if (path.includes('/sso/embed')) return { text: '' };
    if (path.includes('/sso/signin')) {
      return { text: method === 'POST' ? (options.login ?? success) : signinPage };
    }
    if (path.includes('/verifyMFA/')) return { text: body.includes('mfa-code=123') ? success : '' };
    if (path.includes('oauth_consumer.json')) {
      return { json: { consumer_key: 'ck', consumer_secret: 'cs' } };
    }
    if (path.includes('/preauthorized')) return { text: 'oauth_token=t%2B1&oauth_token_secret=s' };
    if (path.includes('/exchange/user/2.0')) return { json: { access_token: 'at', expires_in: 3600 } }; // prettier-ignore
    if (path.includes('/activities/search')) {
      return {
        json: options.watch === null ? [] : [{ activityId: 42, startTimeLocal: '2026-12-22 06:00', activityType: { typeKey: 'strength_training' } }], // prettier-ignore
      };
    }
    if (path.includes('/activity/42/exerciseSets')) {
      if (method === 'GET') {
        return { json: { activityId: 42, exerciseSets: [{ setType: 'ACTIVE', duration: 31 }] } };
      }
      names += 1;
      return options.refuseNames && names < 3 ? { status: 400 } : { status: 204, text: '' };
    }
    if (path.endsWith('/workout-service/workout')) return { json: { workoutId: 9 } };
    if (path.includes('/schedule/9')) return { json: {} };
    return { status: 404 };
  };
}

const legs = session('2026-12-22', [
  exercise('kb-goblet-squat', [[24, 10], [24, 9]]), // prettier-ignore
]);

describe('signing requests', () => {
  const sha1 = async (bytes: Uint8Array) => mockSha1(bytes);

  it('matches the published HMAC-SHA1 examples (RFC 2202)', async () => {
    const hex = async (key: string, text: string) =>
      [...(await hmacSha1(key, text, sha1))]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
    expect(await hex('Jefe', 'what do ya want for nothing?')).toBe(
      'effcdf6ae5eb2fa2d27416d5f184df9c259a7c79',
    );
    expect(await hex('\u000b'.repeat(20), 'Hi There')).toBe(
      'b617318655057264e28bc0b6fb378c8ef146be00',
    );
  });

  it('signs as another OAuth 1 implementation does', async () => {
    const header = await oauthHeader(
      {
        method: 'POST',
        url: 'https://api.example.com/1.1/update.json?include_entities=true',
        form: { status: 'Hello Ladies + Gentlemen, a signed OAuth request!' },
      },
      { consumerKey: 'consumer', consumerSecret: 'one', token: 'user', tokenSecret: 'two' },
      { nonce: 'nonce', seconds: 1318622958 },
      sha1,
    );
    expect(header).toContain('oauth_signature="tpeYQFsoB4f9%2BXIb%2B9hA2jlKCs8%3D"');
  });
});

describe('Garmin', () => {
  afterEach(() => signOutOfGarmin());

  it('signs in, keeps the token but never the password', async () => {
    answers = garmin();
    expect(await signInToGarmin(' me@example.com ', 'hunter2')).toEqual({ step: 'done' });
    expect(await garminAccount()).toBe('me@example.com');
    const kept = await getItemAsync('health.garmin');
    expect(kept).toContain('t+1');
    expect(kept).not.toContain('hunter2');
    expect(kept).not.toContain('"at"');
  });

  it('asks for a code when Garmin does', async () => {
    answers = garmin({ login: `<title>Enter MFA code</title>${signinPage}` });
    expect(await signInToGarmin('me@example.com', 'x')).toEqual({ step: 'code', formToken: 'abc' });
    await expect(sendGarminCode('me@example.com', '999', 'abc')).rejects.toThrow('Try a new one');
    await sendGarminCode('me@example.com', '123', 'abc');
    expect(await garminAccount()).toBe('me@example.com');
  });

  it('counts a sign-in it can’t read as none', async () => {
    for (const kept of ['{broken', '{"account":"me"}', '[]']) {
      await writeSecret('health.garmin', kept);
      expect(await garminAccount()).toBeNull();
      await expect(copySetsToWatch(legs)).rejects.toThrow('Sign in to Garmin');
    }
  });

  it('signs out of the web page too, also without a connection', async () => {
    answers = garmin();
    await signInToGarmin('me@example.com', 'x');
    calls.length = 0;
    answers = () => {
      throw new TypeError('offline');
    };
    await signOutOfGarmin();
    expect(calls.map((call) => call.path)).toEqual(['sso.garmin.com/sso/logout']);
    expect(await garminAccount()).toBeNull();
  });

  it('stops at once after "delete everything", token in memory or not', async () => {
    answers = garmin();
    await signInToGarmin('me@example.com', 'x');
    await sendWorkoutToWatch(legs, 90);
    await writeSecret('health.garmin', null);
    await expect(copySetsToWatch(legs)).rejects.toThrow('Sign in to Garmin');
  });

  it('says what went wrong', async () => {
    answers = garmin({ login: '<title>Sign in</title>' });
    await expect(signInToGarmin('a', 'b')).rejects.toThrow('wrong');
    answers = garmin({ login: 'Your account is LOCKED' });
    await expect(signInToGarmin('a', 'b')).rejects.toThrow('locked the account');
    answers = () => ({ status: 429 });
    await expect(signInToGarmin('a', 'b')).rejects.toThrow('in an hour');
    await expect(copySetsToWatch(legs)).rejects.toThrow('Sign in to Garmin');
  });

  it('copies the sets into the watch’s activity', async () => {
    answers = garmin();
    await signInToGarmin('me@example.com', 'x');
    const merged = await copySetsToWatch(legs);
    expect(merged).toMatchObject({ phone: 2, paired: 1, workSeconds: 31 });
    const put = calls.find((call) => call.method === 'PUT');
    expect(put?.headers['Authorization']).toBe('Bearer at');
    const sent = JSON.parse(put?.body ?? '{}') as { exerciseSets: unknown[] };
    expect(sent.exerciseSets[0]).toMatchObject({ duration: 31, repetitionCount: 10, weight: 24_000 }); // prettier-ignore
  });

  it('tries with fewer names when Garmin refuses them', async () => {
    answers = garmin({ refuseNames: true });
    await signInToGarmin('me@example.com', 'x');
    expect((await copySetsToWatch(legs))?.phone).toBe(2);
    const puts = calls.filter((call) => call.method === 'PUT');
    expect(puts).toHaveLength(3);
    expect(puts[2]?.body).toContain('"name":null');
  });

  it('knows when the watch has not synced yet', async () => {
    answers = garmin({ watch: null });
    await signInToGarmin('me@example.com', 'x');
    expect(await copySetsToWatch(legs)).toBeNull();
  });

  it('sends a planned workout to the calendar', async () => {
    answers = garmin();
    await signInToGarmin('me@example.com', 'x');
    await sendWorkoutToWatch(legs, 90);
    expect(calls.at(-1)).toMatchObject({ method: 'POST', body: '{"date":"2026-12-22"}' });
  });

  it('makes one workout, however often it is sent before it has a day', async () => {
    const usual = garmin();
    let down = true;
    answers = (call) => (call.path.includes('/schedule/9') && down ? { status: 500 } : usual(call));
    await signInToGarmin('me@example.com', 'x');
    const made = () => calls.filter((call) => call.path.endsWith('/workout-service/workout'));
    const taps = [sendWorkoutToWatch(legs, 90), sendWorkoutToWatch(legs, 90)];
    for (const tap of taps) await expect(tap).rejects.toThrow('a day');
    down = false;
    await sendWorkoutToWatch(legs, 90);
    expect(made()).toHaveLength(1);
    // On the calendar now: sending it again is asking for another one.
    await sendWorkoutToWatch(legs, 90);
    expect(made()).toHaveLength(2);
  });

  it('gets a new hourly token by itself when the old one is refused', async () => {
    const usual = garmin();
    let refused = false;
    answers = (call) => {
      if (call.path.includes('/activities/search') && !refused) {
        refused = true;
        return { status: 401 };
      }
      return usual(call);
    };
    await signInToGarmin('me@example.com', 'x');
    expect(await copySetsToWatch(legs)).not.toBeNull();
  });

  it('reads intensity minutes with the official key', async () => {
    await writeSecret('health.garmin-personal', 'pk');
    answers = ({ path }) => {
      if (path.includes('/token')) return { text: '"day-token"' };
      if (path.includes('/activities/search')) return { json: [] };
      if (path.endsWith('2026-12-21')) return { status: 404 };
      return { json: { moderateIntensityMinutes: 40, vigorousIntensityMinutes: 5 } };
    };
    const days = await fetchIntensity(['2026-12-21', '2026-12-22']);
    expect(days).toEqual([{ date: '2026-12-22', moderate: 40, vigorous: 5, inWorkouts: 0 }]);
    expect(calls[0]?.headers['Authorization']).toBe('ApiKey pk');
    expect(calls[1]?.headers['Authorization']).toBe('Bearer day-token');
  });
});

describe('intervals.icu', () => {
  it('uses the key of the user and reads both lists', async () => {
    await writeSecret('health.intervals', 'key');
    answers = ({ path }) =>
      path.includes('/activities')
        ? { json: [{ id: 'a', type: 'Run', start_date_local: '2026-12-22T06:00:00' }] }
        : { json: [{ id: '2026-12-22', hrv: 60, weight: 80 }] };
    const found = await fetchIntervals('../evil', '2026-12-23');
    expect(found.activities).toHaveLength(1);
    expect(found.weights).toHaveLength(1);
    expect(calls[0]?.headers['Authorization']).toBe(`Basic ${btoa('API_KEY:key')}`);
    // Only a real athlete id goes into the address.
    expect(calls[0]?.path).toContain('/athlete/0/activities?oldest=2026-09-30&newest=2026-12-24');
    await sendWeight('i123', '2026-12-23', 80.456);
    expect(calls.at(-1)).toMatchObject({ method: 'PUT', body: '{"weight":80.46}' });
    expect(calls.at(-1)?.path).toContain('/athlete/i123/wellness/2026-12-23');
  });

  it('never takes an odd answer for an empty list of workouts', async () => {
    await writeSecret('health.intervals', 'key');
    answers = () => ({ json: { error: 'maintenance' } });
    await expect(fetchIntervals('', '2026-12-23')).rejects.toThrow('can’t use');
  });

  it('explains a bad key and no connection', async () => {
    answers = () => ({ status: 401 });
    await expect(checkIntervalsKey('x', '')).rejects.toThrow('refused the key');
    expect(serviceMessage(new TypeError('Network request failed'), 'intervals.icu')).toContain(
      'Check your connection',
    );
  });
});

describe('the coach', () => {
  const models = [{ id: 'small-2' }, { id: 'big-opus-2' }, { id: 'big-opus-1' }];

  it('picks the newest big model unless the user chose one', () => {
    const list = models.map(({ id }) => ({ id, name: id }));
    expect(pickModel(list, '')).toBe('big-opus-2');
    expect(pickModel(list, 'small-2')).toBe('small-2');
    expect(pickModel(list, 'gone')).toBe('big-opus-2');
    expect(pickModel([], '')).toBeNull();
  });

  it('returns the words without the thinking, and nothing half finished', async () => {
    await writeSecret('health.coach', 'sk');
    let stop = 'end_turn';
    answers = ({ path }) =>
      path.includes('/models')
        ? { json: { data: models } }
        : {
            json: {
              stop_reason: stop,
              content: [
                { type: 'thinking', thinking: '' },
                { type: 'text', text: '**Today:** rest' },
              ],
            },
          };
    expect(await askCoach('day', 'data', '')).toBe('Today: rest');
    expect(calls.at(-1)?.headers['x-api-key']).toBe('sk');
    expect(calls.at(-1)?.body).toContain('"model":"big-opus-2"');
    stop = 'max_tokens';
    await expect(askCoach('day', 'data', '')).rejects.toThrow('arrive whole');
    stop = 'refusal';
    await expect(askCoach('day', 'data', '')).rejects.toThrow('declined');
    answers = () => ({ status: 401 });
    await expect(askCoach('day', 'data', '')).rejects.toThrow('key doesn’t work');
  });
});
