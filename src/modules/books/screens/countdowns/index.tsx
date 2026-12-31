import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { Group, LinkRow } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';
import { useToday } from '@/hooks/use-today';

import { BookList } from '../../components/book-list';
import { type Entry, EntrySheet } from '../../components/entry-sheet';
import { SyncLine } from '../../components/sync-line';
import { useListDelete } from '../../components/use-list-delete';
import { useListSync } from '../../components/use-list-sync';
import { useCountdowns, useSaveCountdown } from '../../data/list-queries';
import { countdownText } from '../../domain/lists-sync';

/** The days the Picco counts down to. */
export function BooksCountdowns() {
  const today = useToday();
  const formatDate = useFormatDate();
  const countdowns = useCountdowns();
  const sync = useListSync('countdowns');
  const save = useSaveCountdown();
  const remove = useListDelete('countdowns', sync);
  const [entry, setEntry] = useState<Entry | null>(null);
  return (
    <ModuleScreen id="books-countdowns" title="Countdowns" scrolls={false}>
      <QueryGate queries={[countdowns]} id="books-countdowns">
        <BookList
          data={countdowns.data}
          renderItem={({ item: { id, title, date } }) => (
            <Group>
              <LinkRow
                title={title}
                value={`${countdownText(date, today)}\n${formatDate(date)}`}
                onPress={() => setEntry({ id, title, date })}
                testID={`books-countdown-${id}`}
              />
            </Group>
          )}
          header={
            <View style={styles.header}>
              <SyncLine kind="countdowns" sync={sync} />
              <PrimaryButton
                label="Add a countdown"
                onPress={() => setEntry({ id: null, title: '', date: today })}
                testID="books-countdowns-add"
              />
            </View>
          }
          empty={
            <EmptyState
              title="No countdowns"
              description="Add a day to look forward to, and the Picco counts down to it."
              testID="books-countdowns-empty"
            />
          }
          testID="books-countdowns-list"
        />
      </QueryGate>
      <EntrySheet
        id="books-countdown"
        heading={entry?.id ? 'Change the countdown' : 'New countdown'}
        entry={entry}
        onSave={({ id, title, date = today }, done) =>
          save.mutate(
            { id, title, date },
            {
              onSuccess: () => {
                sync.soon();
                done();
              },
              onError: done,
            },
          )
        }
        onDelete={remove}
        onClose={() => setEntry(null)}
      />
    </ModuleScreen>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.three, paddingBottom: Spacing.two },
});
