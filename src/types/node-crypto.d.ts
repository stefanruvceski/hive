// The part of Node's crypto that tests use in place of the phone's (src/utils/hmac.test.ts, the
// feeder's tests and src/lib/picco-box-testing.ts). Declared here because the app has no Node types.
declare module 'node:crypto' {
  type Hashing = {
    update: (data: Uint8Array | string) => Hashing;
    digest: { (): Uint8Array; (as: 'hex' | 'base64'): string };
  };
  export function createHash(name: 'md5' | 'sha1' | 'sha256'): Hashing;
  export function createHmac(name: 'sha1' | 'sha256', key: string): Hashing;

  type Cipher = { update: (data: Uint8Array) => Uint8Array; final: () => Uint8Array };
  export function createCipheriv(
    name: 'aes-128-gcm' | 'aes-256-gcm',
    key: Uint8Array,
    nonce: Uint8Array,
  ): Cipher & { getAuthTag: () => Uint8Array };
  export function createDecipheriv(
    name: 'aes-128-gcm' | 'aes-256-gcm',
    key: Uint8Array,
    nonce: Uint8Array,
  ): Cipher & { setAuthTag: (tag: Uint8Array) => void };
}
