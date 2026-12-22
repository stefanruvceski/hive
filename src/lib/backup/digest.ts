import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';

import type { Digest } from './app-backup';

/** SHA-256 by the phone's own code, off the JS thread: a backup can be many megabytes. */
export const nativeDigest: Digest = (text) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text);
