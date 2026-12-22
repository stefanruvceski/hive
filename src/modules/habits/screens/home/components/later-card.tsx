import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { Icon } from '@/components/ui/icon';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';
import { useTheme } from '@/hooks/use-theme';

import { TextButton } from './text-button';
import type { Todo } from '../../../domain/todos';

type Props = {
  todos: readonly Todo[];
  onEdit: (id: string) => void;
  onMoveToToday: (id: string) => void;
  onDelete: (id: string) => void;
};

/** Open to-dos for the days ahead, folded away: they are planned, not something for today. */
export function LaterCard({ todos, onEdit, onMoveToToday, onDelete }: Props) {
  const theme = useTheme();
  const ripple = useRipple();
  const formatDate = useFormatDate();
  const [open, setOpen] = useState(false);
  if (todos.length === 0) return null;

  return (
    <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.card}>
      <Pressable
        role="button"
        aria-expanded={open}
        aria-label={`Later, ${todos.length}`}
        onPress={() => setOpen(!open)}
        android_ripple={ripple}
        testID="habits-later"
        style={({ pressed }) => [styles.header, pressFade(pressed)]}>
        <ThemedText type="listHeader">{`Later · ${todos.length}`}</ThemedText>
        <Icon
          name={
            open
              ? { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' }
              : { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }
          }
          size={Layout.control.glyph}
          tintColor={theme.textSecondary}
        />
      </Pressable>
      {open &&
        todos.map((todo) => (
          <Fragment key={todo.id}>
            <View style={[styles.separator, { backgroundColor: theme.separator }]} />
            <View style={styles.item} testID={`habits-later-${todo.id}`}>
              <ThemedText>{todo.title}</ThemedText>
              <ThemedText type="footnote" themeColor="textSecondary">
                {formatDate(todo.date)}
              </ThemedText>
              <View style={styles.actions}>
                <TextButton
                  label="Move to today"
                  accessibilityLabel={`Move to today: ${todo.title}`}
                  onPress={() => onMoveToToday(todo.id)}
                  testID={`habits-later-${todo.id}-move`}
                />
                <TextButton
                  label="Edit"
                  accessibilityLabel={`Edit to-do: ${todo.title}`}
                  onPress={() => onEdit(todo.id)}
                  testID={`habits-later-${todo.id}-edit`}
                />
                <TextButton
                  label="Delete"
                  destructive
                  accessibilityLabel={`Delete to-do: ${todo.title}`}
                  onPress={() => onDelete(todo.id)}
                  testID={`habits-later-${todo.id}-delete`}
                />
              </View>
            </View>
          </Fragment>
        ))}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', marginBottom: Spacing.three },
  header: {
    minHeight: Layout.minTouchAndroid,
    paddingHorizontal: Layout.listRow.paddingHorizontal,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  item: {
    paddingHorizontal: Layout.listRow.paddingHorizontal,
    paddingTop: Spacing.two,
    gap: Spacing.half,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginStart: -Layout.listRow.paddingHorizontal,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginStart: Layout.listRow.paddingHorizontal,
  },
});
