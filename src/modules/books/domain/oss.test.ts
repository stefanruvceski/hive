import { createHash, createHmac } from 'node:crypto';

import { isStorage, signPut } from './oss';

const sha1 = async (bytes: Uint8Array) => new Uint8Array(createHash('sha1').update(bytes).digest());
const bucket = { name: 'onyx-cloud-us', host: 'oss-us-west-1.aliyuncs.com' };
const keys = { id: 'STS.key', secret: 'secret', token: 'the/token==' };
const at = new Date('2026-12-31T20:00:00Z');

it('signs what OSS checks, and keeps every secret in the headers', async () => {
  const { url, headers } = await signPut(
    bucket,
    'u1/push/nano/a.epub',
    'application/epub+zip',
    keys,
    at,
    sha1,
  );

  expect(url).toBe('https://onyx-cloud-us.oss-us-west-1.aliyuncs.com/u1/push/nano/a.epub');
  const text =
    'PUT\n\napplication/epub+zip\nThu, 31 Dec 2026 20:00:00 GMT\nx-oss-date:Thu, 31 Dec 2026 20:00:00 GMT\nx-oss-security-token:the/token==\n/onyx-cloud-us/u1/push/nano/a.epub';
  expect(headers).toEqual({
    Authorization: `OSS STS.key:${createHmac('sha1', 'secret').update(text).digest('base64')}`,
    'x-oss-date': 'Thu, 31 Dec 2026 20:00:00 GMT',
    'x-oss-security-token': 'the/token==',
  });
});

const elsewhere = [
  { ...bucket, host: 'evil.example.com' },
  { ...bucket, host: 'oss-us-west-1.aliyuncs.com.evil.com' },
  { ...bucket, host: 'oss-us-west-1.aliyuncs.com/x' },
  { ...bucket, name: 'a.evil.com/' },
];

it('believes only Alibaba’s own storage', () => {
  expect(isStorage(bucket)).toBe(true);
});

it.each(elsewhere)('signs nothing for %p', async (place) => {
  expect(isStorage(place)).toBe(false);
  await expect(signPut(place, 'a', 'x', keys, at, sha1)).rejects.toThrow('storage');
});

it('refuses a name that would read differently in the address', async () => {
  await expect(signPut(bucket, 'u/a b?c', 'x', keys, at, sha1)).rejects.toThrow('storage');
});
