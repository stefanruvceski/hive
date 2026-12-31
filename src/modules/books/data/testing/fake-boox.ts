// Jest only: a small BOOX, in the shape its real server answers. It checks the token, keeps two lists
// and can lose an answer after doing what it was asked.
import type { RemoteAnswer, RemoteRequest } from '@/lib/api';
import { type Json, object, objects, text } from '@/utils/json';

type Row = Json & { _id: string };

const TOKEN = 'token-1';
const CODE = '123456';

export const boox = {
  uid: 'u42',
  todos: [] as Row[],
  countdowns: [] as Row[],
  pushes: [] as Json[],
  taken: new Set<string>(),
  /** `METHOD path`, in the order they came. */
  asked: [] as string[],
  tokenWorks: true,
  offline: false,
  /** The next batch is done, and its answer lost. */
  loseNext: false,
  /** What else happens while BOOX is busy with the next thing it is sent. */
  meanwhile: null as null | (() => void),
  now: '2026-12-31T12:00:00.000Z',
  reset() {
    Object.assign(boox, { todos: [], countdowns: [], pushes: [], asked: [], uid: 'u42' });
    Object.assign(boox, { tokenWorks: true, offline: false, loseNext: false, meanwhile: null });
    boox.taken.clear();
  },
};

const wrapped = (data: unknown, result = 0): RemoteAnswer => ({
  status: 200,
  text: JSON.stringify({ result_code: result, data }),
});

let count = 0;

function batch(rows: Row[], { scene, list }: Json): { rows: Row[]; answer: Json } {
  const done: Json[] = [];
  let next = rows;
  for (const row of objects(list)) {
    if (scene === 'add') {
      count += 1;
      const _id = `s${count}`;
      next = [...next, { ...row, _id, createdAt: boox.now, updatedAt: boox.now }];
      done.push({ ok: true, id: _id, customId: row['customId'] });
      continue;
    }
    const id = text(row['id']);
    const known = next.some(({ _id }) => _id === id);
    if (known && scene === 'delete') next = next.filter(({ _id }) => _id !== id);
    if (known && scene === 'update') {
      const { id: _id, ...change } = row;
      next = next.map((one) => (one._id === id ? { ...one, ...change, updatedAt: boox.now } : one));
    }
    done.push({ ok: known, id });
  }
  return { rows: next, answer: { list: done, failed: done.filter(({ ok }) => !ok).length } };
}

/** Takes the place of `remote()`. */
export async function answerAsBoox(
  url: string,
  request: RemoteRequest = {},
): Promise<RemoteAnswer> {
  const { host, pathname, searchParams } = new URL(url);
  if (host !== 'www.booxtiles.com') throw new Error(`Asked ${host}`);
  const method = request.method ?? 'GET';
  boox.asked.push(`${method} ${pathname}`);
  if (boox.offline) throw new TypeError(`Network request failed: ${url}`);
  const body = object(JSON.parse(typeof request.body === 'string' ? request.body : '{}'));

  if (method === 'POST') {
    boox.meanwhile?.();
    boox.meanwhile = null;
  }

  if (pathname.endsWith('/signupByPhoneOrEmail')) {
    return body['code'] === CODE ? wrapped({ token: TOKEN }) : wrapped(null, 102001);
  }
  if (!boox.tokenWorks || request.headers?.['Authorization'] !== `Bearer ${TOKEN}`) {
    return { status: 401, text: '' };
  }
  switch (`${method} ${pathname}`) {
    case 'GET /api/v2/nano/users/me':
      return wrapped({ uid: boox.uid });
    case 'GET /api/v2/nano/users/devices':
      return wrapped([{ id: 'd1', name: 'My Picco' }]);
    case 'GET /api/1/config/buckets':
      return wrapped({
        'onyx-cloud': { bucket: 'onyx-cloud-us', aliEndpoint: 'oss-us-west-1.aliyuncs.com' },
      });
    case 'GET /api/1/config/stss':
      return wrapped({ AccessKeyId: 'id', AccessKeySecret: 'secret', SecurityToken: 'sts' });
    case 'POST /api/v2/nano/push':
    case 'POST /api/v2/nano/push/url':
      boox.pushes.push(body);
      return wrapped({ _id: `push${boox.pushes.length}` });
    case 'GET /api/v2/nano/push/status':
      return wrapped({ downloaded: boox.taken.has(searchParams.get('id') ?? '') });
    case 'GET /api/v2/nano/todo':
      return wrapped({ list: boox.todos });
    case 'GET /api/v2/nano/countdownDay':
      return wrapped({ list: boox.countdowns });
    case 'POST /api/v2/nano/todo/batch':
    case 'POST /api/v2/nano/countdownDay/batch': {
      const list = pathname.includes('todo') ? 'todos' : 'countdowns';
      const { rows, answer } = batch(boox[list], body);
      boox[list] = rows;
      if (boox.loseNext) {
        boox.loseNext = false;
        throw new TypeError('Network request failed');
      }
      return wrapped(answer);
    }
    default:
      return { status: 404, text: '{}' };
  }
}
