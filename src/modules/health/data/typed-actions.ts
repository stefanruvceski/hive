import { showSnackbar } from '@/components/ui/snackbar';
import { useToday } from '@/hooks/use-today';
import { noActions, type TypedAction } from '@/utils/typed-action';

import { useRecentHealth, useSetWeight } from './health-queries';
import { formatKg } from '../domain/numbers';
import { readTypedWeight } from '../domain/typed-weight';

/** "82.4 kg" in Search: today's weight. */
export function useHealthTypedActions(text: string): readonly TypedAction[] {
  const today = useToday();
  const data = useRecentHealth(today).data;
  const save = useSetWeight();
  const kg = readTypedWeight(text);
  if (kg === null || !data) return noActions;
  const before = data.weights.find((weight) => weight.date === today)?.kg ?? null;
  return [
    {
      id: 'health-weight',
      title: `Log weight: ${formatKg(kg)}`,
      detail: before === null ? 'Today' : `Today, instead of ${formatKg(before)}`,
      run: () =>
        void save.mutateAsync({ date: today, kg }).then(
          () =>
            showSnackbar({
              message: `Weight ${formatKg(kg)} saved.`,
              actionLabel: 'Undo',
              onAction: () => save.mutate({ date: today, kg: before }),
            }),
          () => showSnackbar({ message: 'The weight was not saved.', tone: 'error' }),
        ),
    },
  ];
}
