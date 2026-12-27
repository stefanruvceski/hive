// How Tuya's phone API signs and encrypts a request, as its own SDK does it (customerapi.py). Pure:
// the caller brings the hashes and AES, which on the phone are native.
import { type Hash, hmac } from '@/utils/hmac';

export type TuyaCrypto = {
  md5: Hash;
  sha256: Hash;
  /** AES-128-GCM: the encrypted bytes with the 16-byte tag at the end. */
  seal: (key: Uint8Array, nonce: Uint8Array, plain: Uint8Array) => Promise<Uint8Array>;
  open: (key: Uint8Array, nonce: Uint8Array, sealed: Uint8Array) => Promise<Uint8Array>;
};

const NONCE = 12;
const bytesOf = (text: string) => new TextEncoder().encode(text);
const hex = (bytes: Uint8Array) =>
  [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}
const fromBase64 = (text: string) =>
  Uint8Array.from(atob(text), (character) => character.charCodeAt(0));

export type RequestKeys = { hashKey: string; secret: string };

/** The keys of one request. The secret is used as its 16 characters, not as hex. */
export async function requestKeys(
  requestId: string,
  refreshToken: string,
  crypto: TuyaCrypto,
): Promise<RequestKeys> {
  const hashKey = hex(await crypto.md5(bytesOf(requestId + refreshToken)));
  const secret = hex(await hmac(requestId, hashKey, crypto.sha256)).slice(0, 16);
  return { hashKey, secret };
}

/** Compact JSON, encrypted: the nonce, the text and the tag as one base64. */
export async function encrypt(
  value: object,
  secret: string,
  nonce: Uint8Array,
  crypto: TuyaCrypto,
): Promise<string> {
  const sealed = await crypto.seal(bytesOf(secret), nonce, bytesOf(JSON.stringify(value)));
  const all = new Uint8Array(NONCE + sealed.length);
  all.set(nonce);
  all.set(sealed, NONCE);
  return toBase64(all);
}

export async function decrypt(text: string, secret: string, crypto: TuyaCrypto): Promise<string> {
  const all = fromBase64(text);
  const plain = await crypto.open(bytesOf(secret), all.slice(0, NONCE), all.slice(NONCE));
  return new TextDecoder().decode(plain);
}

export type Signed = {
  clientId: string;
  requestId: string;
  /** Milliseconds. */
  time: string;
  accessToken: string;
  /** The encrypted query and body, before any URL encoding; empty when there is none. */
  query?: string;
  body?: string;
};

export async function sign(request: Signed, hashKey: string, crypto: TuyaCrypto): Promise<string> {
  const { clientId, requestId, time, accessToken, query = '', body = '' } = request;
  const head = [
    ['X-appKey', clientId],
    ['X-requestId', requestId],
    ['X-time', time],
    ['X-token', accessToken],
  ]
    .filter(([, value]) => value !== '')
    .map(([name, value]) => `${name}=${value}`)
    .join('||');
  return hex(await hmac(hashKey, head + query + body, crypto.sha256));
}
