import { useState } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { QueryGate } from '@/components/ui/query-gate';

import { Details } from './components/details';
import { useFollowPrints, usePrint } from '../../data/queries';
import { isGoing } from '../../domain/job-text';

type Props = { id: string };

/** One print: its picture, everything about it, and what can still be done with it. */
export function PrintsJob({ id }: Props) {
  const print = usePrint(id);
  const [error, setError] = useState<string | null>(null);
  useFollowPrints(print.data ? isGoing(print.data) : false);
  return (
    <ModuleScreen id="prints-job" title="Print" error={error}>
      <QueryGate queries={[print]} id="prints-job">
        {print.data ? (
          <Details print={print.data} onError={setError} />
        ) : (
          <EmptyState
            title="This print is gone"
            description="It was deleted from the list."
            testID="prints-job-empty"
          />
        )}
      </QueryGate>
    </ModuleScreen>
  );
}
