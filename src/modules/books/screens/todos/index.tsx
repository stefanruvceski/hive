import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { GlassSurface } from '@/components/ui/glass-surface';
import { Icon } from '@/components/ui/icon';
import { ModuleScreen } from '@/components/ui/module-screen';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { showSnackbar } from '@/components/ui/snackbar';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { BookList } from '../../components/book-list';
import { type Entry, EntrySheet } from '../../components/entry-sheet';
import { SyncLine } from '../../components/sync-line';
import { useListDelete } from '../../components/use-list-delete';
import { useListSync } from '../../components/use-list-sync';
import { type PiccoTodo, useSaveTodo, useTickTodo, useTodos } from '../../data/list-queries';

/** The to-dos the Picco shows. On the reader they can only be read, so they are kept here. */
export function BooksTodos() {
  const todos = useTodos();
  const sync = useListSync('todos');
  const save = useSaveTodo();
  const tick = useTickTodo();
  const remove = useListDelete('todos', sync);
  const [entry, setEntry] = useState<Entry | null>(null);
  const onTick = ({ id, done }: PiccoTodo) =>
    tick.mutate(
      { id, done: !done },
      {
        onSuccess: sync.soon,
        onError: () => showSnackbar({ message: 'Could not save that. Try again.', tone: 'error' }),
      },
    );
  return (
    <ModuleScreen id="books-todos" title="To-dos" scrolls={false}>
      <QueryGate queries={[todos]} id="books-todos">
        <BookList
          data={todos.data}
          renderItem={({ item }) => (
            <TodoRow
              todo={item}
              onTick={() => onTick(item)}
              onOpen={() => setEntry({ id: item.id, title: item.title })}
            />
          )}
          header={
            <View style={styles.header}>
              <SyncLine kind="todos" sync={sync} />
              <PrimaryButton
                label="Add a to-do"
                onPress={() => setEntry({ id: null, title: '' })}
                testID="books-todos-add"
              />
            </View>
          }
          empty={
            <EmptyState
              title="No to-dos"
              description="What you add here shows on the Picco."
              testID="books-todos-empty"
            />
          }
          testID="books-todos-list"
        />
      </QueryGate>
      <EntrySheet
        id="books-todo"
        heading={entry?.id ? 'Change the to-do' : 'New to-do'}
        entry={entry}
        onSave={({ id, title }, done) =>
          save.mutate(
            { id, title },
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

type RowProps = { todo: PiccoTodo; onTick: () => void; onOpen: () => void };

function TodoRow({ todo: { id, title, done }, onTick, onOpen }: RowProps) {
  const theme = useTheme();
  const ripple = useRipple();
  return (
    <GlassSurface kind="glass" blur={false} radius={Layout.radius.row} style={styles.row}>
      <Pressable
        role="checkbox"
        aria-checked={done}
        aria-label={title}
        onPress={onTick}
        android_ripple={ripple}
        testID={`books-todo-check-${id}`}
        style={({ pressed }) => [styles.check, pressFade(pressed)]}>
        <Icon
          name={
            done
              ? { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }
              : { ios: 'circle', android: 'radio_button_unchecked', web: 'radio_button_unchecked' }
          }
          tintColor={done ? theme.accent : theme.textTertiary}
          size={Layout.control.glyph}
        />
      </Pressable>
      <Pressable
        role="button"
        aria-label={`Change ${title}`}
        onPress={onOpen}
        android_ripple={ripple}
        testID={`books-todo-${id}`}
        style={({ pressed }) => [styles.title, pressFade(pressed)]}>
        <ThemedText themeColor={done ? 'textTertiary' : 'text'}>{title}</ThemedText>
      </Pressable>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.three, paddingBottom: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'stretch', overflow: 'hidden' },
  check: {
    width: Layout.minTouchAndroid,
    minHeight: Layout.listRow.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: Spacing.two,
    paddingEnd: Spacing.three,
  },
});
