// The phone's own crypto for domain/tuya-crypto.ts.
import {
  aesDecryptAsync,
  AESEncryptionKey,
  aesEncryptAsync,
  AESSealedData,
  CryptoDigestAlgorithm,
  digest,
  getRandomBytes,
} from 'expo-crypto';

import type { TuyaCrypto } from '../domain/tuya-crypto';

const hash = (algorithm: CryptoDigestAlgorithm) => async (bytes: Uint8Array) =>
  new Uint8Array(await digest(algorithm, bytes as Uint8Array<ArrayBuffer>));

const NONCE = 12;

export const phoneCrypto: TuyaCrypto = {
  md5: hash(CryptoDigestAlgorithm.MD5),
  sha256: hash(CryptoDigestAlgorithm.SHA256),
  seal: async (key, nonce, plain) => {
    const sealed = await aesEncryptAsync(plain, await AESEncryptionKey.import(key), {
      nonce: { bytes: nonce },
    });
    // Nonce, text and tag in one; the caller has the nonce already.
    return (await sealed.combined('bytes')).slice(NONCE);
  },
  open: async (key, nonce, sealed) =>
    aesDecryptAsync(AESSealedData.fromParts(nonce, sealed), await AESEncryptionKey.import(key)),
};

/** The letters Tuya's SDK makes its nonces of. */
const letters = 'ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678';

export const newNonce = (): Uint8Array =>
  getRandomBytes(NONCE).map((byte) => letters.charCodeAt(byte % letters.length));
