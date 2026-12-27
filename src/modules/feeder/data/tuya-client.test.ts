import { readSecret, writeSecret } from '@/lib/secrets';

import { type FakeTuya, fakeTuya, testIds, testPlan } from './test-tuya';
import {
  accountState,
  checkLogin,
  chooseFeeder,
  fetchFeeder,
  findFeeders,
  LOGIN_WAIT_MS,
  sendCommand,
  signOut,
  startLogin,
  TuyaError,
} from './tuya-client';

jest.mock('expo-secure-store', () => {
  const kept = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => kept.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => void kept.set(key, value)),
    deleteItemAsync: jest.fn(async (key: string) => void kept.delete(key)),
  };
});
let mockRequest = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => `00000000-0000-4000-8000-${String((mockRequest += 1)).padStart(12, '0')}`,
}));
jest.mock('./phone-crypto', () => ({
  phoneCrypto:
    jest.requireActual<typeof import('../domain/test-crypto')>('../domain/test-crypto').nodeCrypto,
  newNonce: () => new TextEncoder().encode('ABCDEFGHJKMN'),
}));

let tuya: FakeTuya;

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date('2026-12-28T10:00:00Z'), doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] }); // prettier-ignore
  tuya = fakeTuya();
  await writeSecret('feeder.tuya', null);
});
afterEach(() => jest.useRealTimers());

async function signIn() {
  await startLogin(testIds.userCode);
  tuya.confirmed = true;
  await checkLogin();
}
async function connect() {
  await signIn();
  await findFeeders();
  await chooseFeeder(0);
}
const failure = async (action: Promise<unknown>): Promise<TuyaError> => {
  const error: unknown = await action.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (!(error instanceof TuyaError)) throw new Error('expected a TuyaError');
  return error;
};

describe('signing in', () => {
  it('shows the code to scan, waits, and saves the login once it is confirmed', async () => {
    expect(await startLogin(` ${testIds.userCode} `)).toBe(
      `tuyaSmart--qrLogin?token=${testIds.qrToken}`,
    );
    expect(await checkLogin()).toBe('waiting');
    expect(await accountState()).toBe('out');

    tuya.confirmed = true;
    expect(await checkLogin()).toBe('done');
    expect(await accountState()).toBe('choose');

    expect(await findFeeders()).toEqual([{ place: 0, name: 'Feeder', online: true }]);
    await chooseFeeder(0);
    expect(await accountState()).toBe('ready');
  });

  it('stops waiting after five minutes, but still takes a late yes', async () => {
    await startLogin(testIds.userCode);
    jest.advanceTimersByTime(LOGIN_WAIT_MS + 1);
    expect(await checkLogin()).toBe('expired');
    expect(await checkLogin()).toBe('expired');

    await startLogin(testIds.userCode);
    jest.advanceTimersByTime(LOGIN_WAIT_MS + 1);
    tuya.confirmed = true;
    expect(await checkLogin()).toBe('done');
  });

  it('says so when the user code is wrong', async () => {
    expect((await failure(startLogin('nope'))).message).toMatch(/didn’t accept that user code/);
  });

  it.each(['https://evil.example', 'http://apigw.tuyaeu.com', 'https://apigw.tuyaeu.com.evil.example', '', 7])(
    'sends no token to %s',
    async (endpoint) => {
      tuya.endpoint = endpoint as string;
      await startLogin(testIds.userCode);
      tuya.confirmed = true;
      await failure(checkLogin());
      expect(await readSecret('feeder.tuya')).toBeNull();
    },
  ); // prettier-ignore
});

describe('reading the feeder', () => {
  it('gives what the feeder says and keeps nothing else', async () => {
    await connect();
    expect(await fetchFeeder()).toEqual({
      name: 'Feeder',
      productId: 'xprj7uglkr2bfrab',
      online: true,
      activity: 'standby',
      report: 1,
      lastManual: 1,
      plan: testPlan,
      maxPortions: 12,
    });
    const saved = await readSecret('feeder.tuya');
    expect(saved).not.toMatch(/LOCAL_KEY|192\.0\.2|"lat"|"lon"|example\.com/);
  });

  it('does not take a missing schedule for an empty one', async () => {
    await connect();
    delete tuya.feeder.status['meal_plan'];
    expect((await fetchFeeder()).plan).toBeNull();
    tuya.feeder.status['meal_plan'] = '';
    expect((await fetchFeeder()).plan).toBe('');
  });

  it('gives no answer that comes after the user signed out', async () => {
    await connect();
    const reading = fetchFeeder();
    tuya.onRead = () => void writeSecret('feeder.tuya', null);
    expect((await failure(reading)).problem).toBe('sign-in');
  });

  it('asks for a sign-in when there is none', async () => {
    const error = await failure(fetchFeeder());
    expect(error.signIn).toBe(true);
    expect(tuya.calls).toHaveLength(0);
  });
});

describe('the token', () => {
  const runOut = () => jest.advanceTimersByTime(7200_000 - 30_000);

  it('is renewed once for several requests, and the new pair is kept', async () => {
    await connect();
    runOut();
    await Promise.all([fetchFeeder(), fetchFeeder(), fetchFeeder()]);
    expect(tuya.renewals).toBe(1);
    const saved = await readSecret('feeder.tuya');
    expect(saved).toContain('TEST_REFRESH_2');
    expect(saved).toContain(testIds.device);

    await fetchFeeder();
    expect(tuya.renewals).toBe(1);
  });

  it('is renewed when Tuya ended it early, for a question but never for a command', async () => {
    await connect();
    tuya.accessToken = 'ENDED';
    expect((await fetchFeeder()).online).toBe(true);
    expect(tuya.renewals).toBe(1);

    tuya.accessToken = 'ENDED';
    expect((await failure(sendCommand({ code: 'manual_feed', value: 1 }))).problem).toBe('refused');
    expect(tuya.renewals).toBe(1);
    expect(tuya.commands).toEqual([]);
  });

  it('is not renewed over and over for a feeder that is gone', async () => {
    await signIn();
    await findFeeders();
    await chooseFeeder(0);
    const saved = JSON.parse((await readSecret('feeder.tuya')) ?? '') as { device: object };
    await writeSecret(
      'feeder.tuya',
      JSON.stringify({ ...saved, device: { id: 'GONE', maxPortions: 12 } }),
    );
    await failure(sendCommand({ code: 'manual_feed', value: 1 }));
    expect(tuya.renewals).toBe(0);
  });

  it('that can not be renewed asks to sign in again', async () => {
    await connect();
    runOut();
    tuya.renewable = false;
    const error = await failure(fetchFeeder());
    expect(error).toMatchObject({ problem: 'sign-in', message: 'Sign in to Tuya again.' });
  });

  it('stays gone when the user signed out while it was renewed', async () => {
    await connect();
    runOut();
    const reading = fetchFeeder();
    await writeSecret('feeder.tuya', null);
    await failure(reading);
    expect(await readSecret('feeder.tuya')).toBeNull();
  });
});

describe('a command', () => {
  it('is sent once, as it is', async () => {
    await connect();
    await sendCommand({ code: 'manual_feed', value: 2 });
    expect(tuya.commands).toEqual([{ code: 'manual_feed', value: 2 }]);
  });

  it.each([
    ['lost', 'no-answer', 1],
    ['never-arrives', 'no-answer', 0],
    ['refuse', 'refused', 0],
  ] as const)('%s ends as %s and is not sent again', async (onCommand, problem, arrived) => {
    await connect();
    tuya.onCommand = onCommand;
    expect((await failure(sendCommand({ code: 'manual_feed', value: 2 }))).problem).toBe(problem);
    expect(tuya.commands).toHaveLength(arrived);
    expect(tuya.count('/commands')).toBe(1);
  });

  it('says that nothing was sent when the token could not be renewed first', async () => {
    await connect();
    jest.advanceTimersByTime(7200_000);
    tuya.connected = false;
    const error = await failure(sendCommand({ code: 'manual_feed', value: 2 }));
    expect(error).toMatchObject({ problem: 'refused', message: expect.stringMatching(/Nothing/) });
    expect(tuya.count('/commands')).toBe(0);
  });
});

describe('signing out', () => {
  it('ends the session at Tuya and forgets it here, offline too', async () => {
    await connect();
    await signOut();
    expect(tuya.count('/terminal/expire')).toBe(1);
    expect(await accountState()).toBe('out');

    await connect();
    tuya.connected = false;
    await signOut();
    expect(await accountState()).toBe('out');
  });
});

it('never puts a token, a code or an ID into an error', async () => {
  const errors: TuyaError[] = [];
  tuya.connected = false;
  errors.push(await failure(startLogin(testIds.userCode)));
  tuya.connected = true;
  await startLogin(testIds.userCode);
  tuya.connected = false;
  errors.push(await failure(checkLogin()));
  tuya.connected = true;
  await connect();
  jest.advanceTimersByTime(7200_000);
  tuya.connected = false;
  errors.push(await failure(fetchFeeder()));
  tuya.connected = true;
  tuya.onCommand = 'refuse';
  errors.push(await failure(sendCommand({ code: 'manual_feed', value: 1 })));
  tuya.onCommand = 'lost';
  errors.push(await failure(sendCommand({ code: 'manual_feed', value: 1 })));

  expect(errors).toHaveLength(5);
  for (const error of errors) {
    expect(error.cause).toBeUndefined();
    const everything = `${error.name} ${error.message} ${error.code} ${error.stack?.split('\n')[0]}`;
    expect(everything).not.toMatch(/TEST_|https?:|apigw|\/v1/);
  }
});
