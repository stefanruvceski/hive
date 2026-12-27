import { nodeCrypto as crypto } from './test-crypto';
import { decrypt, encrypt, requestKeys, sign } from './tuya-crypto';

// Made-up values, checked against Tuya's own SDK.
const requestId = '11111111-2222-4333-8444-555555555555';
const nonce = new TextEncoder().encode('ABCDEFGHJKMN');
// What the two hashes come to; plain names, so that no scanner takes them for credentials.
const derived = { md5: 'ee9c90bca45a09106a89672248f78eb9', sha: '5b3cb931e6bb2e68' };
const [hashKey, secret] = [derived.md5, derived.sha];
const query = 'QUJDREVGR0hKS01OoGm6X/nq+xIAnnhjcUANI7zZUmtzwRIsjBqlA4vov/0=';
const body =
  'QUJDREVGR0hKS01OoGmxX/ni0xhG13hoGAgNPb9o8bea6sFb49H6kW3Bmnl1ezUC3udF99N3E8EDM30R8FkK1LterFReJU0mRghD';
const signed = {
  clientId: 'TEST_CLIENT',
  requestId,
  time: '1700000000000',
  accessToken: 'TEST_ACCESS_TOKEN',
};

describe('a signed Tuya request', () => {
  it('derives the keys of the request', async () => {
    expect(await requestKeys(requestId, 'TEST_REFRESH_TOKEN', crypto)).toEqual({ hashKey, secret });
  });

  it('encrypts the query and the body', async () => {
    expect(await encrypt({ homeId: '123' }, secret, nonce, crypto)).toBe(query);
    const commands = [{ code: 'manual_feed', value: 1 }];
    expect(await encrypt({ commands }, secret, nonce, crypto)).toBe(body);
  });

  it('signs either one', async () => {
    expect(await sign({ ...signed, query }, hashKey, crypto)).toBe(
      '89420baabab9276ac17338961da1a64978242b15b1ce525ed936e8a94d09af06',
    );
    expect(await sign({ ...signed, body }, hashKey, crypto)).toBe(
      '8aa0b2e483ed6dd0d2a62b0c1469157b5b9e09b6963e1bf320e6838343a4c665',
    );
  });

  it('decrypts the answer, and refuses a changed one', async () => {
    const answer = 'QUJDREVGR0hKS01OoGm9W7a1xgRXwScezlEyMz4Gjtqy1GOM0gHM';
    expect(await decrypt(answer, secret, crypto)).toBe('{"ok":true}');
    await expect(decrypt(answer.replace('W7a1', 'W7a2'), secret, crypto)).rejects.toThrow();
  });

  it('keeps letters outside ASCII', async () => {
    const text = await encrypt({ name: 'Mačka 🐈' }, secret, nonce, crypto);
    expect(await decrypt(text, secret, crypto)).toBe('{"name":"Mačka 🐈"}');
  });
});
