// A new preview APK on GitHub Releases. An update over the air can't change native code, so after
// such a merge the phone needs a new APK (.github/workflows/preview-apk.yml publishes it).
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

import { publicJson } from '@/lib/api';
import { objects, text } from '@/utils/json';

const RELEASES = 'https://api.github.com/repos/stefanruvceski/hive/releases?per_page=10';
/** The only place an APK may come from. */
const DOWNLOADS = 'https://github.com/stefanruvceski/hive/releases/download/';
const TAG = /^preview-([0-9a-f]{40})$/;

/** What runs on this phone: its native fingerprint and when its code was made. */
export type Running = { runtime: string; createdAt: Date };

/**
 * The address of the newest APK when it is another app version than this one, and newer. An APK built
 * to try something out can be newer than the last release, so another version alone is not enough.
 */
export function newerApk(releases: unknown, running: Running): string | null {
  const found = objects(releases)
    .map((release) => ({
      runtime: TAG.exec(text(release['tag_name']) ?? '')?.[1],
      at: Date.parse(text(release['published_at']) ?? ''),
      url: objects(release['assets'])
        .map((asset) => text(asset['browser_download_url']) ?? '')
        .find((url) => url.startsWith(DOWNLOADS) && url.endsWith('.apk')),
    }))
    .filter(({ runtime, at, url }) => runtime && url && !Number.isNaN(at))
    .sort((a, b) => b.at - a.at)[0];
  if (!found?.url || found.runtime === running.runtime) return null;
  return found.at > running.createdAt.getTime() ? found.url : null;
}

/** Null when there is none, and always for the store's app and on iOS: neither installs an APK. */
export async function findNewApk(): Promise<string | null> {
  const { channel, runtimeVersion, createdAt } = Updates;
  if (Platform.OS !== 'android' || channel !== 'preview' || !runtimeVersion || !createdAt) {
    return null;
  }
  return newerApk(await publicJson(RELEASES), { runtime: runtimeVersion, createdAt });
}
