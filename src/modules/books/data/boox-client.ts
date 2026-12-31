// The only file in Books that talks to BOOX's account server: the one behind BOOX's own app and
// www.booxtiles.com, straight from the phone, with the user's own account. It is not an official API
// and BOOX can change it at any time, so every failure says so and nothing else depends on it
// (docs/decisions/0015).
//
// The sign-in is a code from an email. BOOX sends it only after a check for robots on its website, so
// the user asks for it there; Hive never sees a password and never touches that check. The token is in
// the Keystore, and nothing `remote()` throws leaves this file: every failure is a `BooxError`, which
// has neither an address nor an answer in it.
import { CryptoDigestAlgorithm, digest, randomUUID } from 'expo-crypto';
import type { File } from 'expo-file-system';

import { ApiError, remote, type RemoteRequest } from '@/lib/api';
import { readSecret, writeSecret } from '@/lib/secrets';
import { uploadFile } from '@/lib/transfer';
import { object, text } from '@/utils/json';

import {
  BooxError,
  dataOf,
  readBucket,
  readPushId,
  readStorageKeys,
  readTaken,
  readToken,
  readUid,
} from '../domain/boox';
import { signPut } from '../domain/oss';

const SERVER = 'https://www.booxtiles.com';
/** Where the user asks for the code. */
export const CODE_PAGE = `${SERVER}/login`;
const TIMEOUT_MS = 20_000;

type Session = { token: string; uid: string; email: string };

async function session(): Promise<Session | null> {
  const saved = await readSecret('books.boox');
  if (!saved) return null;
  try {
    const { token, uid, email } = object(JSON.parse(saved));
    const known = text(token);
    return known ? { token: known, uid: readUid({ uid }), email: text(email) ?? '' } : null;
  } catch {
    return null;
  }
}

/** The email of the connected account; null when there is none. */
export const booxAccount = async (): Promise<string | null> => (await session())?.email ?? null;

/** Whose lists they are; null without an account. */
export const booxUid = async (): Promise<string | null> => (await session())?.uid ?? null;

type Ask = { body?: object; signal?: AbortSignal; token: string | null };

async function ask(path: string, { body, signal, token }: Ask): Promise<unknown> {
  const request: RemoteRequest = {
    method: body ? 'POST' : 'GET',
    timeoutMs: TIMEOUT_MS,
    signal,
    maxBytes: 2 * 1024 * 1024,
    headers: {
      Accept: 'application/json',
      'device-lang': 'en_US',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  };
  let answer;
  try {
    answer = await remote(`${SERVER}${path}`, request);
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new BooxError(error instanceof ApiError ? 'changed' : 'offline');
  }
  return dataOf(answer.status, answer.text);
}

/** A question as the connected account. A token that no longer works is forgotten. */
export async function askBoox(path: string, body?: object, signal?: AbortSignal): Promise<unknown> {
  const current = await session();
  if (!current) throw new BooxError('sign-in');
  try {
    return await ask(path, { body, signal, token: current.token });
  } catch (error) {
    const isOver = error instanceof BooxError && error.problem === 'sign-in';
    // A late answer must not end a sign-in that was made in the meantime.
    if (isOver && (await session())?.token === current.token) await disconnectBoox();
    throw error;
  }
}

/** Swaps the code from the email for a token, and gives the account's id. */
export async function connectBoox(email: string, code: string): Promise<string> {
  const token = readToken(
    await ask('/api/v2/nano/users/signupByPhoneOrEmail', {
      body: { mobi: email, code },
      token: null,
    }),
  );
  const uid = readUid(await ask('/api/v2/nano/users/me', { token }));
  await writeSecret('books.boox', JSON.stringify({ token, uid, email }));
  return uid;
}

export const disconnectBoox = () => writeSecret('books.boox', null);

const sha1 = async (bytes: Uint8Array) =>
  new Uint8Array(await digest(CryptoDigestAlgorithm.SHA1, bytes as Uint8Array<ArrayBuffer>));

const mimeTypes: Readonly<Record<string, string>> = { epub: 'application/epub+zip' };

export type CloudFile = {
  file: File;
  name: string;
  extension: string;
  /** Asks BOOX to turn an EPUB into its own format. */
  opub: boolean;
  onProgress?: (sent: number) => void;
  signal?: AbortSignal;
};

/** Puts a file in BOOX's storage and tells the reader about it. Gives the id of the send. */
export async function pushFile(send: CloudFile): Promise<string> {
  const { file, name, extension, opub, onProgress, signal } = send;
  const current = await session();
  if (!current) throw new BooxError('sign-in');
  const [bucket, keys] = await Promise.all([
    askBoox('/api/1/config/buckets', undefined, signal).then(readBucket),
    askBoox('/api/1/config/stss', undefined, signal).then(readStorageKeys),
  ]);
  const key = `${current.uid}/push/nano/${randomUUID()}.${extension}`;
  const mimeType = mimeTypes[extension] ?? 'application/octet-stream';
  try {
    const { url, headers } = await signPut(bucket, key, mimeType, keys, new Date(), sha1);
    await uploadFile(url, file, { headers, mimeType, onProgress, signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    // The storage said no, or is not where it was: not something a better connection helps with.
    const refused =
      error instanceof ApiError || (error instanceof Error && /storage/.test(error.message));
    throw new BooxError(refused ? 'changed' : 'offline');
  }
  const answer = await askBoox('/api/v2/nano/push', {
    resourceType: extension,
    title: name,
    name,
    resourceDisplayName: name,
    resourceKey: key,
    bucket: 'onyx-cloud',
    provider: 'oss',
    sourceType: 0,
    size: file.size,
    ...(extension === 'epub' ? { convertToOpub: opub } : {}),
  }).catch((error: unknown) => {
    throw error instanceof BooxError && error.problem === 'offline'
      ? new BooxError('unsure')
      : error;
  });
  try {
    return readPushId(answer);
  } catch {
    // It said yes, only not under which id.
    throw new BooxError('unsure');
  }
}

/** Whether the reader has fetched what was sent. */
export const isTaken = async (pushId: string, signal?: AbortSignal): Promise<boolean> =>
  readTaken(
    await askBoox(`/api/v2/nano/push/status?id=${encodeURIComponent(pushId)}`, undefined, signal),
  );

/** BOOX reads the page itself and sends the article to the reader. */
export async function pushPage(url: string): Promise<void> {
  readPushId(await askBoox('/api/v2/nano/push/url', { url }));
}
