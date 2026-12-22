import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { GlassSurface } from '@/components/ui/glass-surface';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Fonts, Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useToday } from '@/hooks/use-today';

import { DayField } from './day-field';
import type { TimeOfDay } from '../../../data/schema';
import { canSave, normalizeName, timeOfDayOptions } from '../../../domain/habits';

type Props = {
  /** `date` only when it is not for today. */
  onAdd: (todo: { title: string; timeOfDay: TimeOfDay; date?: string }) => void;
};

/**
 * One line to add a to-do; the part of the day and the day to put it in show once there is a title.
 * The keyboard stays open, so a few can be typed in a row.
 */
export function TodoAdd({ onAdd }: Props) {
  const theme = useTheme();
  const [title, setTitle] = useState('');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('anytime');
  const today = useToday();
  // Null = today, also after midnight with the screen open.
  const [date, setDate] = useState<string | null>(null);

  const submit = () => {
    if (!canSave(title)) return;
    const todo = { title: normalizeName(title), timeOfDay };
    onAdd(date && date !== today ? { ...todo, date } : todo);
    setTitle('');
    // The next one is for today again: a day chosen once would silently hide the ones after it.
    setDate(null);
  };

  return (
    <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.card}>
      <View style={styles.row}>
        <TextInput
          value={title}
          onChangeText={setTitle}
          onSubmitEditing={submit}
          placeholder="Add a to-do"
          placeholderTextColor={theme.textQuaternary}
          selectionColor={theme.accent}
          cursorColor={theme.accent}
          aria-label="New to-do"
          returnKeyType="done"
          submitBehavior="submit"
          style={[styles.input, { color: theme.text }]}
          maxLength={120}
          testID="habits-todo-add-input"
        />
        <PrimaryButton
          label="Add"
          size="compact"
          onPress={submit}
          disabled={!canSave(title)}
          testID="habits-todo-add-submit"
        />
      </View>
      {canSave(title) && (
        <>
          <SegmentedControl
            label="Part of the day"
            options={timeOfDayOptions}
            value={timeOfDay}
            onChange={setTimeOfDay}
            testID="habits-todo-add-time"
          />
          <DayField
            value={date ?? today}
            today={today}
            onChange={setDate}
            testID="habits-todo-add-day"
          />
        </>
      )}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing.two,
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  // ThemedText's `row` type (17, system font); a TextInput can't use ThemedText.
  input: {
    flex: 1,
    minHeight: Layout.minTouch,
    paddingHorizontal: Spacing.two,
    fontFamily: Fonts.sans,
    fontSize: 17,
  },
});
