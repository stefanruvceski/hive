// For tests: the phone's AES done by Node, and the letters as the Picco locks them.
import { createCipheriv, createDecipheriv } from 'node:crypto';

const NONCE = 12;
const TAG = 16;

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
const base64Of = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

function lock(plain: Uint8Array, key: Uint8Array): Uint8Array {
  const nonce = new Uint8Array(NONCE).fill(5);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  const parts = [nonce, cipher.update(plain), cipher.final(), cipher.getAuthTag()];
  return Uint8Array.from(parts.flatMap((part) => [...part]));
}

function open(sealed: Uint8Array, key: Uint8Array): Uint8Array {
  const decipher = createDecipheriv('aes-256-gcm', key, sealed.subarray(0, NONCE));
  decipher.setAuthTag(sealed.subarray(-TAG));
  const text = decipher.update(sealed.subarray(NONCE, -TAG));
  return Uint8Array.from([...text, ...decipher.final()]);
}

export const lockAsPicco = (letter: string, key: string): string =>
  base64Of(lock(new TextEncoder().encode(letter), bytesOf(key)));
export const openAsPicco = (letter: string, key: string): string =>
  new TextDecoder().decode(open(bytesOf(letter), bytesOf(key)));

/** The part of expo-crypto that picco-box.ts uses. */
export const mockAes = () => ({
  AESEncryptionKey: { import: async (key: string) => bytesOf(key) },
  AESSealedData: { fromCombined: (text: string) => bytesOf(text) },
  aesEncryptAsync: async (plain: Uint8Array, key: Uint8Array) => ({
    combined: async () => base64Of(lock(plain, key)),
  }),
  aesDecryptAsync: async (sealed: Uint8Array, key: Uint8Array) => open(sealed, key),
});
