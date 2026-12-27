import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { eq, sql } from 'drizzle-orm';

import { showSnackbar } from '@/components/ui/snackbar';
import { getDb } from '@/lib/db/client';
import { formatExact } from '@/utils/amount';
import { toIsoDate } from '@/utils/format-date';
import { noActions, type TypedAction } from '@/utils/typed-action';

import { moneyKeys, useCategories, useDeleteEntry } from './queries';
import { moneyEntries } from './schema';
import { newId } from '../domain/ids';
import { categoryForTyped, readTypedEntry, type TypedEntry } from '../domain/typed-entry';

/**
 * What was bought before and where it was filed, each once with the last time: the same coffee is
 * there hundreds of times, and all of it is looked through on every key press. Dropped when Search
 * closes.
 */
const pastQuery = () =>
  queryOptions({
    queryKey: [...moneyKeys.entries(), 'typed'] as const,
    queryFn: async () =>
      getDb()
        .select({
          kind: moneyEntries.kind,
          note: moneyEntries.note,
          itemName: moneyEntries.itemName,
          categoryId: moneyEntries.categoryId,
          createdAt: sql<string>`max(${moneyEntries.createdAt})`,
        })
        .from(moneyEntries)
        .where(eq(moneyEntries.space, 'private'))
        .groupBy(
          moneyEntries.kind,
          moneyEntries.note,
          moneyEntries.itemName,
          moneyEntries.categoryId,
        )
        .all(),
    gcTime: 0,
  });

/** Saves a private entry in dinars for today and hands back its id. */
export function useAddTypedEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      kind,
      amountMinor,
      note,
      categoryId,
    }: TypedEntry & { categoryId: string }) => {
      const id = newId();
      const now = new Date();
      getDb()
        .insert(moneyEntries)
        .values({
          id,
          space: 'private',
          kind,
          amountMinor,
          currency: 'RSD',
          amountRsdMinor: amountMinor,
          categoryId,
          date: toIsoDate(now),
          note,
          createdAt: now.toISOString(),
        })
        .run();
      return id;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: moneyKeys.entries() }),
  });
}

/** "coffee 350" in Search: an expense for today, filed where coffee went last time. */
export function useMoneyTypedActions(text: string): readonly TypedAction[] {
  const entry = readTypedEntry(text);
  const past = useQuery({ ...pastQuery(), enabled: entry !== null }).data;
  const categories = useCategories().data;
  const add = useAddTypedEntry();
  const remove = useDeleteEntry();
  if (!entry || !past || !categories) return noActions;
  const category = categoryForTyped(entry, past, categories);
  if (!category) return noActions;
  const amount = formatExact(entry.amountMinor);
  return [
    {
      id: 'money-add',
      title: `Add ${entry.kind}: ${entry.note}, ${amount}`,
      detail: `${category.emoji} ${category.name}, private, today`,
      run: () =>
        void add.mutateAsync({ ...entry, categoryId: category.id }).then(
          (id) =>
            showSnackbar({
              message: `${entry.note}, ${amount} added.`,
              actionLabel: 'Undo',
              onAction: () => remove.mutate(id),
            }),
          () => showSnackbar({ message: 'The entry was not saved.', tone: 'error' }),
        ),
    },
  ];
}
