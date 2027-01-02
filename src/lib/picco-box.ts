// Letters between this phone and the Picco (ADR 0023). Each side leaves its own in a box on the server the
// Picco named, and takes the other one. They are locked here with a key only the phone and the Picco have.
import { aesDecryptAsync, AESEncryptionKey, aesEncryptAsync, AESSealedData } from 'expo-crypto';

import { type PiccoBox, readInvitation } from '@/utils/picco-invitation';

import { remote } from './api';
import { readSecret, writeSecret } from './secrets';
import { ServiceError } from './service-error';

const TIMEOUT_MS = 15_000;
/** The server keeps 16 KB at most. */
const MAX_BYTES = 20_000;

/** Null until the code on the Picco was scanned. */
export async function readPiccoBox(): Promise<PiccoBox | null> {
  const code = await readSecret('picco.box');
  return code ? readInvitation(code) : null;
}

const listeners = new Set<() => void>();

/** Called after a Picco was connected or forgotten. */
export function onPiccoBoxChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The code as it was scanned; null forgets the Picco. */
export async function keepPiccoBox(code: string | null): Promise<void> {
  await writeSecret('picco.box', code);
  listeners.forEach((listener) => listener());
}

async function post({ server, word }: PiccoBox, query: string, body: string) {
  const answer = await remote(`${server}/api/box?${query}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${word}`, 'Content-Type': 'text/plain' },
    body,
    timeoutMs: TIMEOUT_MS,
    maxBytes: MAX_BYTES,
  });
  if (answer.status === 401) {
    throw new ServiceError(
      'The Picco’s server doesn’t know this phone. Scan the code again.',
      true,
    );
  }
  if (answer.status !== 200 && answer.status !== 204) {
    throw new ServiceError('The Picco’s server can’t answer now. Try again later.');
  }
  return answer.text.trim();
}

/** Whether the server lets this phone in. Changes nothing there. */
export async function knockAtPiccoBox(box: PiccoBox): Promise<void> {
  await post(box, '', '');
}

/** Leaves our letter, and gives the Picco's: null when there is none that this key opens. */
export async function swapPiccoLetters(box: PiccoBox, letter: string): Promise<string | null> {
  const key = await AESEncryptionKey.import(box.key, 'base64');
  const sealed = await aesEncryptAsync(new TextEncoder().encode(letter), key);
  const found = await post(box, 'put=plan&get=log', await sealed.combined('base64'));
  if (!found) return null;
  try {
    return new TextDecoder().decode(await aesDecryptAsync(AESSealedData.fromCombined(found), key));
  } catch {
    // Left before the Picco was given a new key, or not by it.
    return null;
  }
}
