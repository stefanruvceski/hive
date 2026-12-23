import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { FormError } from '@/components/ui/form-error';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { TextButton } from '@/components/ui/text-button';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { doneHaptic } from '@/lib/haptics';

import { Card } from '../../../components/card';
import { useAccounts } from '../../../data/account-queries';
import { ServiceError, serviceMessage } from '../../../data/service-error';
import { useCopyToWatch } from '../../../data/watch-queries';
import { mergeSummary } from '../../../domain/garmin-sets';
import { restLine } from '../../../domain/strength';
import type { Session } from '../../../domain/types';
import { openConnections } from '../../links';

/**
 * The reason sets are ticked on the phone: the watch ran a free strength workout, and here its
 * empty sets get their exercises, reps and weights.
 */
export function WatchCard({ session }: { session: Session }) {
  const accounts = useAccounts();
  const copy = useCopyToWatch();
  const guard = useSubmitGuard();
  const [waiting, setWaiting] = useState(false);
  if (!accounts.data) {
    return (
      <Card title="Copy to the watch" testID="health-watch">
        <QueryGate queries={[accounts]} id="health-watch">
          {null}
        </QueryGate>
      </Card>
    );
  }

  if (!accounts.data.garmin) {
    return (
      <Card
        title="Copy to the watch"
        about="Sign in to Garmin once, and the sets you tick here go into the strength workout your watch recorded."
        testID="health-watch">
        <PrimaryButton
          label="Sign in to Garmin"
          onPress={openConnections}
          testID="health-watch-connect"
        />
      </Card>
    );
  }
  const start = () => {
    setWaiting(false);
    guard((release) =>
      copy.mutate(session, {
        onSuccess: (result) => {
          if (result.status === 'copied') doneHaptic();
          else setWaiting(true);
        },
        onSettled: release,
      }),
    );
  };
  const copied = copy.data?.status === 'copied' ? copy.data.merged : null;
  const done = session.watchSyncedAt !== null;
  const rest = restLine(session);
  return (
    <Card title={done ? 'On your watch ✓' : 'Copy to the watch'} testID="health-watch">
      <ThemedText type="hint" role="status" testID="health-watch-status">
        {copied
          ? mergeSummary(copied)
          : done
            ? 'The sets are in your Garmin workout.'
            : 'Exercises, reps and kilograms go into the workout your watch recorded. Its times and heart rate stay as they are.'}
      </ThemedText>
      {done && rest ? <ThemedText type="hint">{rest}</ThemedText> : null}
      {waiting ? (
        <ThemedText
          type="hint"
          themeColor="textSecondary"
          role="alert"
          testID="health-watch-waiting">
          Garmin has no strength workout from this day yet. Open Garmin Connect so the watch syncs,
          then try again.
        </ThemedText>
      ) : null}
      {copy.isError ? (
        <FormError message={serviceMessage(copy.error, 'Garmin')} testID="health-watch-error" />
      ) : null}
      {copy.error instanceof ServiceError && copy.error.signIn ? (
        <TextButton
          label="Sign in again"
          align="start"
          onPress={openConnections}
          testID="health-watch-again"
        />
      ) : null}
      {done ? (
        <TextButton
          label={copy.isPending ? 'Copying…' : 'Copy again'}
          align="start"
          disabled={copy.isPending}
          onPress={start}
          testID="health-watch-copy"
        />
      ) : (
        <PrimaryButton
          label={copy.isPending ? 'Copying…' : waiting ? 'Try again' : 'Copy sets to the watch'}
          disabled={copy.isPending}
          onPress={start}
          testID="health-watch-copy"
        />
      )}
    </Card>
  );
}
