import { ThemedText } from '@/components/themed-text';
import { Chips, Group } from '@/components/ui/form-fields';
import { useFormatDate } from '@/hooks/use-format-date';

import { type Repeat, repeats } from '../../../data/schema';
import { nextDay, repeatLabels, throughAfterSave } from '../../../domain/repeat';

const options = [
  { value: 'none' as const, label: 'Never' },
  ...repeats.map((r) => ({ value: r, label: repeatLabels[r] })),
];

/** Whether the expense comes back by itself, and when the next one is added. */
export function RepeatGroup({
  repeat,
  onChange,
  date,
  saved,
  today,
}: {
  repeat: Repeat | null;
  onChange: (repeat: Repeat | null) => void;
  date: string;
  /** How it is stored now; null for a new expense. */
  saved: { repeat: Repeat | null; through: string | null } | null;
  today: string;
}) {
  const formatDate = useFormatDate();
  const next = repeat
    ? nextDay({ date, repeat, through: throughAfterSave(saved, repeat, today) })
    : null;
  return (
    <Group title="Repeat">
      <Chips
        label="Repeat"
        options={options}
        value={repeat ?? 'none'}
        onChange={(value) => onChange(value === 'none' ? null : value)}
        idPrefix="split-expense-repeat"
      />
      {next ? (
        <ThemedText type="footnote" themeColor="textTertiary" testID="split-expense-repeat-next">
          {`The next one is added on ${formatDate(next)}. Later changes here count only for the ones still to come.`}
        </ThemedText>
      ) : null}
    </Group>
  );
}
