// Jest only, never bundled: a small Tuya cloud in place of `fetch`. It checks signatures and
// encrypts like the real one, with made-up IDs and tokens, and never reaches the network.
import { nodeCrypto } from '../domain/test-crypto';
import { decrypt, encrypt, requestKeys, sign } from '../domain/tuya-crypto';

const nonce = new TextEncoder().encode('ABCDEFGHJKMN');

export type FakeCall = { method: string; path: string };

export const testIds = {
  userCode: 'TEST_USER_CODE',
  qrToken: 'TEST_QR_TOKEN',
  home: 'TEST_HOME',
  device: 'TEST_DEVICE',
} as const;

/** 07:30 one portion and 18:00 two portions, every day, on. */
export const testPlan = 'fwceAQF/EgACAQ==';

export type FakeTuya = ReturnType<typeof fakeTuya>;

export function fakeTuya() {
  const tuya = {
    calls: [] as FakeCall[],
    /** The commands that arrived. */
    commands: [] as { code: string; value: unknown }[],
    /** Set to see one of a command's bodies refused or lost; `lost`: it arrives, the answer does not. */
    onCommand: 'ok' as 'ok' | 'refuse' | 'lost' | 'never-arrives',
    /** False: the phone has no connection. */
    connected: true,
    confirmed: false,
    accessToken: 'TEST_ACCESS_1',
    refreshToken: 'TEST_REFRESH_1',
    endpoint: 'https://apigw.tuyaeu.com',
    renewals: 0,
    renewable: true,
    devices: 1,
    feeder: {
      online: true,
      name: 'Feeder',
      product_id: 'xprj7uglkr2bfrab',
      status: {
        meal_plan: testPlan,
        manual_feed: 1,
        feed_state: 'standby',
        feed_report: 1,
      } as Record<string, unknown>,
    },
    /** Reads of the feeder that still show the old schedule after a write; it takes a moment. */
    staleReads: 0,
    /** Runs on every read of the feeder. */
    onRead: () => undefined as void,
  };
  let shownPlan: unknown = null;

  const device = (id: string) => ({
    id,
    ...tuya.feeder,
    category: 'cwwsq',
    // Things the app must not keep.
    local_key: 'TEST_LOCAL_KEY',
    ip: '192.0.2.1',
    lat: '1.0',
    lon: '2.0',
    time_zone: '+02:00',
    status: Object.entries(tuya.feeder.status).map(([code, value]) => ({
      code,
      value: code === 'meal_plan' && tuya.staleReads > 0 ? shownPlan : value,
    })),
  });

  const refusal = (code: string) => ({ success: false, code, msg: `no ${testIds.device}`, t: 1 });

  function command({ code, value }: { code: string; value: unknown }) {
    if (tuya.onCommand === 'never-arrives') throw new TypeError('Network request failed');
    if (tuya.onCommand === 'refuse') return refusal('2003');
    tuya.commands.push({ code, value });
    shownPlan = tuya.feeder.status['meal_plan'];
    if (code !== 'factory_reset') tuya.feeder.status[code] = value;
    if (tuya.onCommand === 'lost') throw new TypeError('Network request failed');
    return true;
  }

  function result(path: string, query: Record<string, string>, body: unknown): unknown {
    if (path === '/v1.0/m/life/users/homes') return [{ ownerId: testIds.home, name: 'Home' }];
    if (path === '/v1.0/m/life/ha/home/devices') {
      if (query['homeId'] !== testIds.home) return refusal('1106');
      const feeders = Array.from({ length: tuya.devices }, (_, i) =>
        device(i === 0 ? testIds.device : `${testIds.device}_${i}`),
      );
      return [{ id: 'TEST_LAMP', category: 'dj', name: 'Lamp', status: [] }, ...feeders];
    }
    if (path === '/v1.0/m/life/ha/devices/detail') {
      tuya.onRead();
      const answer = [device(query['devIds'] ?? '')];
      if (tuya.staleReads > 0) tuya.staleReads -= 1;
      return answer;
    }
    if (path === `/v1.1/m/life/${testIds.device}/specifications`) {
      const values = '{"unit":"","min":1,"max":12,"scale":0,"step":1}';
      return { functions: [{ code: 'manual_feed', type: 'Integer', values }], status: [] };
    }
    if (path === `/v1.1/m/thing/${testIds.device}/commands`) {
      const [first] = (body as { commands: { code: string; value: unknown }[] }).commands;
      return first ? command(first) : refusal('1109');
    }
    if (path === '/v1.0/m/token/terminal/expire') return true;
    if (path.startsWith('/v1.0/m/token/')) {
      if (!tuya.renewable) return refusal('1010');
      tuya.renewals += 1;
      const n = tuya.renewals + 1;
      return {
        accessToken: `TEST_ACCESS_${n}`,
        refreshToken: `TEST_REFRESH_${n}`,
        expireTime: 7200,
        uid: 'TEST_UID',
      };
    }
    return refusal('1108');
  }

  async function signedAnswer(url: URL, init: RequestInit): Promise<object> {
    const headers = init.headers as Record<string, string>;
    const requestId = headers['X-requestId'] ?? '';
    const { hashKey, secret } = await requestKeys(requestId, tuya.refreshToken, nodeCrypto);
    const query = url.searchParams.get('encdata') ?? '';
    const body = init.body ? (JSON.parse(String(init.body)) as { encdata: string }).encdata : '';
    const signature = await sign(
      {
        clientId: headers['X-appKey'] ?? '',
        requestId,
        time: headers['X-time'] ?? '',
        accessToken: headers['X-token'] ?? '',
        query,
        body,
      },
      hashKey,
      nodeCrypto,
    );
    if (signature !== headers['X-sign']) return refusal('1004');
    const renewal = url.pathname.startsWith('/v1.0/m/token/') && !url.pathname.endsWith('expire');
    if (!renewal && headers['X-token'] !== tuya.accessToken) return refusal('1010');
    const open = async (text: string): Promise<unknown> =>
      text ? JSON.parse(await decrypt(text, secret, nodeCrypto)) : {};
    const answer = result(
      url.pathname,
      (await open(query)) as Record<string, string>,
      await open(body),
    );
    if (typeof answer === 'object' && answer !== null && 'success' in answer) return answer;
    if (renewal) {
      const { accessToken, refreshToken } = answer as Record<string, string>;
      Object.assign(tuya, { accessToken, refreshToken });
    }
    const sealed = await encrypt(answer as object, secret, nonce, nodeCrypto);
    return { success: true, t: Date.now(), result: sealed };
  }

  function loginAnswer(url: URL, init: RequestInit): object {
    if (init.method === 'POST') {
      return url.searchParams.get('usercode') === testIds.userCode
        ? { success: true, result: { qrcode: testIds.qrToken }, t: 1 }
        : refusal('E0020001');
    }
    if (!tuya.confirmed) return refusal('E0020003');
    return {
      success: true,
      t: Date.now(),
      result: {
        access_token: tuya.accessToken,
        refresh_token: tuya.refreshToken,
        expire_time: 7200,
        uid: 'TEST_UID',
        terminal_id: 'TEST_TERMINAL',
        endpoint: tuya.endpoint,
        username: 'someone@example.com',
      },
    };
  }

  const fetchFake = jest.fn(async (address: string, init: RequestInit = {}) => {
    const url = new URL(address);
    tuya.calls.push({ method: init.method ?? 'GET', path: url.pathname });
    if (!tuya.connected) throw new TypeError(`Network request failed: ${address}`);
    const json =
      url.host === 'apigw.iotbing.com' ? loginAnswer(url, init) : await signedAnswer(url, init);
    return { status: 200, ok: true, url: address, text: async () => JSON.stringify(json) };
  });
  globalThis.fetch = fetchFake as unknown as typeof fetch;

  return Object.assign(tuya, {
    /** Calls to one address. */
    count: (part: string) => tuya.calls.filter(({ path }) => path.includes(part)).length,
  });
}
