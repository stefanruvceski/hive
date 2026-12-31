// What BOOX's cloud answers, read with care: it is not an official API, so anything may be missing.
// Pure; tested in boox.test.ts with answers in the shape the real server gives.
import { type Json, number, object, objects, text } from '@/utils/json';

import type { Bucket, StorageKeys } from './oss';

/**
 * - `sign-in`: the account has to be connected again.
 * - `code`: the code from the email is wrong or too old.
 * - `offline`: BOOX could not be reached.
 * - `changed`: it answered something Hive doesn't understand, or said no without a reason Hive knows.
 * - `unsure`: everything was sent and the answer was lost. Never send it again by itself.
 */
export type BooxProblem = 'sign-in' | 'code' | 'offline' | 'changed' | 'unsure';

/** Never carries an address, a token or the server's words: it ends up in the error log. */
export class BooxError extends Error {
  constructor(public readonly problem: BooxProblem) {
    super(`BOOX: ${problem}`);
    this.name = 'BooxError';
  }
}

export const booxProblemText = {
  'sign-in': 'Connect your BOOX account again.',
  code: 'The code is wrong or too old. Ask for a new one.',
  offline: 'Can’t reach BOOX. Check your connection.',
  changed: 'BOOX answered something Hive doesn’t understand. Sending over Wi-Fi still works.',
  unsure: 'The connection was lost at the end. Look at the Picco before you send it again.',
} satisfies Record<BooxProblem, string>;

/** Wrong code, too old, or for another address. */
const codeProblems = new Set([102001, 102002, 100012, 111111]);

/** The part of an answer that matters; throws what went wrong otherwise. */
export function dataOf(status: number, body: string): unknown {
  // Only this one ends a sign-in, like on BOOX's own site: a 403 can come from a firewall on the way.
  if (status === 401) throw new BooxError('sign-in');
  let answer: unknown;
  try {
    answer = JSON.parse(body);
  } catch {
    throw new BooxError(status >= 500 ? 'offline' : 'changed');
  }
  const { result_code: result, data } = object(answer);
  if (typeof result === 'number' && result !== 0) {
    throw new BooxError(codeProblems.has(result) ? 'code' : 'changed');
  }
  if (status < 200 || status >= 300) throw new BooxError(status >= 500 ? 'offline' : 'changed');
  // Some answers come without the wrapping.
  return result === undefined && data === undefined ? answer : data;
}

const needed = <T>(value: T | null): T => {
  if (value === null) throw new BooxError('changed');
  return value;
};

const idOf = (row: Json): string | null => {
  const id = row['id'] ?? row['_id'];
  return typeof id === 'number' ? String(id) : text(id);
};

export const readToken = (data: unknown): string => needed(text(object(data)['token']));

/** The account's id, part of where its files go. */
export function readUid(data: unknown): string {
  const uid = object(data)['uid'];
  const known = typeof uid === 'number' ? String(uid) : text(uid);
  if (!known || !/^[\w-]{1,64}$/.test(known)) throw new BooxError('changed');
  return known;
}

/** The storage for sent books, as a bucket and the host it is on. */
export function readBucket(data: unknown): Bucket {
  const bucket = object(object(data)['onyx-cloud']);
  return {
    name: needed(text(bucket['bucket'])),
    host: needed(text(bucket['aliEndpoint'])).replace(/^https?:\/\//, ''),
  };
}

export function readStorageKeys(data: unknown): StorageKeys {
  const keys = object(data);
  return {
    id: needed(text(keys['AccessKeyId'])),
    secret: needed(text(keys['AccessKeySecret'])),
    token: needed(text(keys['SecurityToken'])),
  };
}

export const readPushId = (data: unknown): string => needed(idOf(object(data)));

export const readTaken = (data: unknown): boolean => object(data)['downloaded'] === true;

export type BooxDevice = { id: string; name: string };

export function readDevices(data: unknown): BooxDevice[] {
  const list = Array.isArray(data) ? data : (object(data)['list'] ?? object(data)['devices']);
  return objects(list).flatMap((device, index) => {
    const name = text(device['name']) ?? text(device['displayModel']) ?? text(device['model']);
    return name ? [{ id: idOf(device) ?? String(index), name }] : [];
  });
}

// ── Lists shown on the reader ───────────────────────────────────────────────────────────────────

export type ListKind = 'todos' | 'countdowns';

/** What a to-do or a countdown says. */
export type Line = {
  title: string;
  /** Always false for a countdown. */
  done: boolean;
  /** `YYYY-MM-DD`; null for a to-do. */
  date: string | null;
};

/** A to-do or a countdown as BOOX has it. */
export type RemoteRow = {
  serverId: string;
  /** The id Hive gave it, when Hive made it. */
  customId: string | null;
  createdAt: string | null;
  /** Null when it has no text or day Hive can read. It is still there, so it must not be forgotten. */
  line: Line | null;
};

const instant = (value: unknown): string | null => {
  const at = typeof value === 'string' || typeof value === 'number' ? new Date(value) : null;
  return at && !Number.isNaN(at.getTime()) ? at.toISOString() : null;
};

/** The day the server means: it stores midnight, so the plain date is cut off when there is one. */
function dayOf(value: unknown): string | null {
  const plain = typeof value === 'string' ? /^\d{4}-\d{2}-\d{2}$/.exec(value)?.[0] : undefined;
  if (plain) return plain;
  const at = instant(value);
  if (!at) return null;
  const local = new Date(at);
  const two = (part: number) => String(part).padStart(2, '0');
  return `${local.getFullYear()}-${two(local.getMonth() + 1)}-${two(local.getDate())}`;
}

export function readRows(data: unknown, kind: ListKind): RemoteRow[] {
  const { list } = object(data);
  // Without a list this is not an empty one: every row on the phone would be deleted.
  if (!Array.isArray(list)) throw new BooxError('changed');
  const rows = objects(list).flatMap((row): RemoteRow[] => {
    const serverId = text(row['_id']) ?? idOf(row);
    if (!serverId) return [];
    const title = text(row['content']) ?? text(row['title']);
    const date = kind === 'countdowns' ? dayOf(row['date']) : null;
    const isReadable = title && (kind === 'todos' || date);
    return [
      {
        serverId,
        customId: text(row['customId']),
        createdAt: instant(row['createdAt']),
        line: isReadable
          ? { title, done: kind === 'todos' && row['finished'] === true, date }
          : null,
      },
    ];
  });
  // Which row it is can't be told, so it would count as deleted.
  if (rows.length !== list.length) throw new BooxError('changed');
  return rows;
}

/** Which rows of a batch went through, by the id that was sent, with BOOX's id. */
export function readBatch(data: unknown): ReadonlyMap<string, string> {
  const done = new Map<string, string>();
  for (const row of objects(object(data)['list'])) {
    const id = idOf(row);
    if (row['ok'] === true && id) done.set(text(row['customId']) ?? id, id);
  }
  return done;
}

// ── Bookstore and wallpapers ────────────────────────────────────────────────────────────────────

export type StoreCategory = {
  id: number;
  name: string;
  books: number | null;
  children: StoreCategory[];
};

export function readCategories(data: unknown): StoreCategory[] {
  const list = Array.isArray(data) ? data : object(data)['data'];
  return objects(list).flatMap((row) => {
    const id = number(row['id']);
    const name = text(row['name']);
    const books = number(row['bookCount']);
    // The server lists empty shelves too.
    if (id === null || !name || books === 0) return [];
    return [{ id, name, books, children: readCategories(row['subCategory'] ?? []) }];
  });
}

export type StoreBook = {
  id: string;
  title: string;
  author: string;
  cover: string | null;
  size: number | null;
};

/** Pictures and books come from here only; another address is left out. */
const isStatic = (url: string) => /^https:\/\/static[a-z-]*\.boox\.com\//.test(url);
const staticUrl = (value: unknown): string | null => {
  const url = text(value);
  return url && isStatic(url) ? url : null;
};

export type Page<T> = { items: T[]; total: number };

export function readBooks(data: unknown): Page<StoreBook> {
  const page = object(data);
  if (!Array.isArray(page['items'])) throw new BooxError('changed');
  return {
    total: number(page['total']) ?? 0,
    items: objects(page['items']).flatMap((row) => {
      const id = idOf(row);
      const title = text(row['name']);
      if (!id || !title) return [];
      return [
        {
          id,
          title,
          author: text(row['author']) ?? '',
          cover: staticUrl(row['image_url'] ?? row['cover']),
          size: number(row['file_size']),
        },
      ];
    }),
  };
}

export const readBookUrl = (data: unknown): string => needed(staticUrl(object(data)['url']));

export type StorePicture = { id: string; title: string; url: string; preview: string };

export function readPictures(data: unknown): Page<StorePicture> {
  const page = object(data);
  if (!Array.isArray(page['items'])) throw new BooxError('changed');
  return {
    total: number(page['count']) ?? 0,
    items: objects(page['items']).flatMap((row) => {
      const id = idOf(row);
      const url = staticUrl(row['url']);
      if (!id || !url) return [];
      // Their storage makes the small copy itself, so the list costs little.
      const preview = `${url}?x-oss-process=image/resize,w_240`;
      return [{ id, title: text(row['title']) ?? 'Wallpaper', url, preview }];
    }),
  };
}
