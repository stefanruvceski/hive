import type { ReactNode } from 'react';

import { ModuleScreen } from '@/components/ui/module-screen';
import { QueryGate } from '@/components/ui/query-gate';

import { useHealthData } from '../data/health-queries';
import type { HealthData } from '../domain/health-data';

type Props = {
  id: string;
  title: string;
  trailing?: ReactNode;
  error?: string | null;
  scrolls?: boolean;
  /** Drawn once the data is there. */
  children: (data: HealthData) => ReactNode;
};

/** A detail screen of Health over the shared snapshot. */
export function HealthPage({ id, title, trailing, error, scrolls, children }: Props) {
  const query = useHealthData();
  return (
    <ModuleScreen id={id} title={title} trailing={trailing} error={error} scrolls={scrolls}>
      <QueryGate queries={[query]} id={id}>
        {query.data ? children(query.data) : null}
      </QueryGate>
    </ModuleScreen>
  );
}
