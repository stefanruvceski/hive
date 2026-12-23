import { router } from 'expo-router';
import { useEffect, useEffectEvent, useRef } from 'react';

import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { QueryGate } from '@/components/ui/query-gate';
import { useToday } from '@/hooks/use-today';

import { useHealthData } from '../../data/health-queries';
import { useStartWorkout } from '../../data/session-queries';
import { type HealthData, planFor } from '../../domain/health-data';
import { isStrength } from '../../domain/types';

/**
 * The shortcut into workout mode, from the widget and from the tile on Home: opens today's workout
 * at once, whatever the plan says.
 */
export function StartScreen() {
  const today = useToday();
  const query = useHealthData();
  const { data } = query;
  const start = useStartWorkout();
  const started = useRef(false);

  const run = (ready: HealthData) => {
    const plan = planFor(ready, today);
    const strength = plan && isStrength(plan.kind) ? plan : null;
    start.mutate(
      {
        data: ready,
        date: today,
        kind: strength?.kind ?? 'strength-upper',
        title: strength?.title ?? 'Strength',
      },
      {
        onSuccess: (id) => router.replace({ pathname: '/health/workout/[id]', params: { id } }),
      },
    );
  };
  const begin = useEffectEvent((ready: HealthData) => {
    if (started.current) return;
    started.current = true;
    run(ready);
  });
  useEffect(() => {
    if (data) begin(data);
  }, [data]);

  return (
    <ModuleScreen id="health-start" title="Workout" scrolls={false}>
      {start.isError && data ? (
        <ErrorState error={start.error} onRetry={() => run(data)} testID="health-start-error" />
      ) : (
        <QueryGate queries={[query]} id="health-start">
          <LoadingState testID="health-start-loading" />
        </QueryGate>
      )}
    </ModuleScreen>
  );
}
