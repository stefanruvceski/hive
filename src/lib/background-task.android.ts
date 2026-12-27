// The only file that uses expo-background-task. Android has one job for the whole of Hive; what each
// app does in it is in src/modules/background.ts.
import { BackgroundTaskResult, registerTaskAsync, unregisterTaskAsync } from 'expo-background-task';
import { defineTask } from 'expo-task-manager';

import { logAppError } from '@/lib/error-log';

const NAME = 'hive-background';
/** At the earliest. Android decides when, and only with a connection and while Hive is closed. */
const EVERY_MINUTES = 30;

export const canWorkInBackground: boolean = true;

/** Only from index.ts: Android looks for it when no screen exists. */
export function defineBackgroundTask(run: () => Promise<void>): void {
  defineTask(NAME, async () => {
    try {
      await run();
      return BackgroundTaskResult.Success;
    } catch (error) {
      logAppError('background', error);
      return BackgroundTaskResult.Failed;
    }
  });
}

// One after the other, so the last wish is the one that counts.
let queue: Promise<void> = Promise.resolve();

/** Has Android run the job, or not. Asking for what is already so changes nothing. */
export function setBackgroundTask(on: boolean): Promise<void> {
  queue = queue
    .catch(() => undefined)
    .then(() =>
      on ? registerTaskAsync(NAME, { minimumInterval: EVERY_MINUTES }) : unregisterTaskAsync(NAME),
    );
  return queue;
}
