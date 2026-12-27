// One look at the feeder while Hive is closed (ADR 0010). It may send the feeder one thing only: the
// schedule from before a one-day change that is over. It never feeds.
import { logAppError } from '@/lib/error-log';
import { queryClient } from '@/lib/query-client';
import { ServiceError } from '@/lib/service-error';

import { refreshLocal } from './keys';
import { readLog } from './log';
import { storedOverrides } from './overrides';
import { putBackInQueue } from './plan-queries';
import { showNotice } from './reminder-notifications';
import { renewOutside } from './renew';
import { storedSettings } from './settings-queries';
import { noteBackgroundCheck, readFeeder, storedStatus } from './status';
import { lostText } from '../domain/overrides';

export async function checkInBackground(): Promise<void> {
  const before = storedStatus();
  if (!before || before.signIn || !storedSettings().backgroundChecks) return;
  try {
    // An offline feeder takes no schedule; the change waits for the next check.
    if ((await readFeeder()).online) {
      const { lost } = await putBackInQueue(queryClient);
      if (lost.length > 0) {
        await showNotice({
          id: `feeder-lost-${lost.map(({ id }) => id).join('-')}`,
          title: 'The schedule was changed elsewhere',
          body: lostText(lost),
        });
      }
    }
  } catch (error) {
    // No answer says nothing about the feeder: the next check asks again.
    if (!(error instanceof ServiceError)) logAppError('feeder.background', error);
  }
  noteBackgroundCheck(new Date());
  // Hive may have been opened meanwhile.
  await refreshLocal(queryClient);
  await renewOutside({
    known: storedStatus(),
    settings: storedSettings(),
    overrides: storedOverrides(),
    log: readLog(),
  });
}
