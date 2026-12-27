// What the apps do while Hive is closed: Android's one job runs this (index.ts). Lives here, next to
// startup-sync.tsx, because only the registry level may know every module.
import { readyWithoutScreens } from '@/lib/db/upgrade';
import { logAppError } from '@/lib/error-log';

import { checkInBackground } from './feeder/data/background-check';

const work = [{ app: 'feeder', run: checkInBackground }] as const;

/** One app after another; one that fails stops no other. */
export async function runInBackground(): Promise<void> {
  // After an app update the tables may be old. The next start with a screen brings them up to date.
  if (!readyWithoutScreens()) return;
  for (const { app, run } of work) {
    try {
      await run();
    } catch (error) {
      logAppError(`background ${app}`, error);
    }
  }
}
