// Puts a file into BOOX's cloud storage (Alibaba's OSS) with the keys BOOX hands out for a short time.
// The signature is OSS's first version, in the headers, so nothing secret is ever in an address. Pure:
// the caller brings the hash. Tested in oss.test.ts against BOOX's own web app.
import { type Hash, hmac } from '@/utils/hmac';

export type Bucket = { name: string; host: string };
export type StorageKeys = { id: string; secret: string; token: string };

const HOST = /^oss-[a-z\d-]+\.aliyuncs\.com$/;
const BUCKET = /^[a-z\d][a-z\d-]{1,61}[a-z\d]$/;

/** BOOX's server says where to send a book; only Alibaba's storage is believed. */
export const isStorage = ({ name, host }: Bucket): boolean => BUCKET.test(name) && HOST.test(host);

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

export type SignedPut = { url: string; headers: Record<string, string> };

/** `key` is letters, digits, `/`, `.` and `-` only, so it reads the same in the address and the signature. */
export async function signPut(
  bucket: Bucket,
  key: string,
  mimeType: string,
  keys: StorageKeys,
  at: Date,
  sha1: Hash,
): Promise<SignedPut> {
  if (!isStorage(bucket) || !/^[\w/.-]+$/.test(key)) throw new Error('Not a place in the storage');
  const date = at.toUTCString();
  const text = [
    'PUT',
    '', // No MD5 of the body: https already sees to it that it arrives whole.
    mimeType,
    date,
    `x-oss-date:${date}`,
    `x-oss-security-token:${keys.token}`,
    `/${bucket.name}/${key}`,
  ].join('\n');
  const signature = toBase64(await hmac(keys.secret, text, sha1));
  return {
    url: `https://${bucket.name}.${bucket.host}/${key}`,
    headers: {
      Authorization: `OSS ${keys.id}:${signature}`,
      'x-oss-date': date,
      'x-oss-security-token': keys.token,
    },
  };
}
