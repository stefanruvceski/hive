import { createHash, createHmac } from 'node:crypto';

import { type Hash, hmac } from './hmac';

const hashOf =
  (name: 'sha1' | 'sha256'): Hash =>
  async (bytes) =>
    new Uint8Array(createHash(name).update(bytes).digest());
const hex = (bytes: Uint8Array) =>
  [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

describe('hmac', () => {
  it('matches the published values (RFC 4231 and RFC 2202, case 2)', async () => {
    expect(hex(await hmac('Jefe', 'what do ya want for nothing?', hashOf('sha256')))).toBe(
      '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
    );
    expect(hex(await hmac('Jefe', 'what do ya want for nothing?', hashOf('sha1')))).toBe(
      'effcdf6ae5eb2fa2d27416d5f184df9c259a7c79',
    );
  });

  it.each([64, 65, 131])('agrees with Node for a key of %i bytes', async (length) => {
    const key = 'k'.repeat(length);
    expect(hex(await hmac(key, 'žuta mačka', hashOf('sha256')))).toBe(
      hex(createHmac('sha256', key).update('žuta mačka').digest()),
    );
  });
});
