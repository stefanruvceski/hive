// Jest only, never bundled: Node's own crypto in place of the phone's.
import { createCipheriv, createDecipheriv, createHash } from 'node:crypto';

import type { TuyaCrypto } from './tuya-crypto';

const TAG = 16;

const join = (...parts: Uint8Array[]) => {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
};

export const nodeCrypto: TuyaCrypto = {
  md5: async (bytes) => new Uint8Array(createHash('md5').update(bytes).digest()),
  sha256: async (bytes) => new Uint8Array(createHash('sha256').update(bytes).digest()),
  seal: async (key, nonce, plain) => {
    const cipher = createCipheriv('aes-128-gcm', key, nonce);
    return join(cipher.update(plain), cipher.final(), cipher.getAuthTag());
  },
  open: async (key, nonce, sealed) => {
    const cipher = createDecipheriv('aes-128-gcm', key, nonce);
    cipher.setAuthTag(sealed.slice(-TAG));
    return join(cipher.update(sealed.slice(0, -TAG)), cipher.final());
  },
};
