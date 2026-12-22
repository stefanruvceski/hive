import { useState } from 'react';

import { SaveButton } from '@/components/ui/save-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { goBack } from '@/utils/navigation';

import { ReceiptEntry } from './receipt-entry';
import { type Category, type Entry, useEntries, useSetReceiptCategory } from '../../data/queries';
import { receiptIdOf } from '../../domain/receipt-entries';
import { Chips, FieldLabel, Group } from '../components/fields';

type Scope = 'item' | 'receipt' | 'shop';

/** A receipt's line with the one thing that is Money's own: its category, for one line or more. */
export function ReceiptCategory({ entry, categories }: { entry: Entry; categories: Category[] }) {
  const refile = useSetReceiptCategory();
  const guard = useSubmitGuard();
  const sameDay = useEntries({ from: entry.date, to: entry.date });
  const receiptId = receiptIdOf(entry.sourceRef);
  const lines = (sameDay.data ?? []).filter((row) => receiptIdOf(row.sourceRef) === receiptId);
  const [categoryId, setCategoryId] = useState(entry.categoryId);
  const [scope, setScope] = useState<Scope>(lines.length > 1 ? 'item' : 'receipt');
  const [error, setError] = useState<string | null>(null);

  const choices = categories.filter(
    (c) =>
      c.space === entry.space && c.kind === 'expense' && (!c.archivedAt || c.id === categoryId),
  );
  const scopes: { value: Scope; label: string }[] = [
    ...(lines.length > 1 ? [{ value: 'item' as const, label: 'This item' }] : []),
    {
      value: 'receipt',
      label: lines.length > 1 ? `Whole receipt (${lines.length} items)` : 'This receipt',
    },
    { value: 'shop', label: `Every receipt from ${entry.note}` },
  ];

  const submit = () => {
    if (!categoryId) return setError('Choose a category.');
    setError(null);
    guard((release) =>
      refile.mutate(
        {
          ids: scope === 'item' || lines.length === 0 ? [entry.id] : lines.map((line) => line.id),
          categoryId,
          shop: scope === 'shop' ? entry.note : undefined,
        },
        {
          onSuccess: () => {
            if (scope === 'shop') {
              showSnackbar({ message: `Receipts from ${entry.note} go to this category now` });
            }
            goBack();
          },
          onError: () => {
            release();
            setError('Could not save. Try again.');
          },
        },
      ),
    );
  };

  return (
    <ReceiptEntry
      entry={entry}
      category={null}
      error={error}
      trailing={
        <SaveButton onPress={submit} disabled={refile.isPending} testID="money-entry-save" />
      }>
      <Group title="Category">
        <Chips
          options={choices.map((c) => ({ value: c.id, label: `${c.emoji} ${c.name}` }))}
          value={categoryId}
          onChange={setCategoryId}
          label="Category"
          idPrefix="money-entry-category"
        />
        <FieldLabel>Use it for</FieldLabel>
        <Chips
          options={scopes}
          value={scope}
          onChange={setScope}
          label="Use it for"
          idPrefix="money-entry-scope"
        />
      </Group>
    </ReceiptEntry>
  );
}
