import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Fonts, Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useToday } from '@/hooks/use-today';

import { DayField } from './day-field';
import { TextButton } from './text-button';
import { BottomSheet } from '../../../components/bottom-sheet';
import type { TimeOfDay } from '../../../data/schema';
import { canSave, normalizeName, timeOfDayOptions } from '../../../domain/habits';

type Props = {
  visible: boolean;
  /** Mount with a new `key` per opening. */
  title: string;
  timeOfDay: TimeOfDay;
  /** The day it is for. */
  date: string;
  /** `date` only when it was changed. */
  onSave: (edit: { title: string; timeOfDay: TimeOfDay; date?: string }) => void;
  onClose: () => void;
};

/** Rename a to-do and move it to another part of the day or another day. */
export function TodoEditSheet({ visible, title, timeOfDay, date, onSave, onClose }: Props) {
  const theme = useTheme();
  const today = useToday();
  const [text, setText] = useState(title);
  const [part, setPart] = useState<TimeOfDay>(timeOfDay);
  const [day, setDay] = useState(date);
  const save = () => {
    if (!canSave(text)) return;
    const edit = { title: normalizeName(text), timeOfDay: part };
    onSave(day === date ? edit : { ...edit, date: day });
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} id="habits-todo-edit">
      <ThemedText type="headline" role="heading">
        Edit to-do
      </ThemedText>
      <View style={[styles.field, { borderColor: theme.controlBorder }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="To-do"
          placeholderTextColor={theme.textQuaternary}
          selectionColor={theme.accent}
          cursorColor={theme.accent}
          aria-label="To-do title"
          returnKeyType="done"
          onSubmitEditing={save}
          style={[styles.input, { color: theme.text }]}
          maxLength={120}
          testID="habits-todo-edit-input"
        />
      </View>
      <SegmentedControl
        label="Part of the day"
        options={timeOfDayOptions}
        value={part}
        onChange={setPart}
        testID="habits-todo-edit-time"
      />
      <DayField value={day} today={today} onChange={setDay} testID="habits-todo-edit-day" />
      <PrimaryButton
        label="Save"
        onPress={save}
        disabled={!canSave(text)}
        testID="habits-todo-edit-save"
      />
      <View style={styles.actions}>
        <TextButton label="Cancel" onPress={onClose} testID="habits-todo-edit-cancel" />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  field: {
    borderWidth: 1,
    borderRadius: Layout.listRow.icon.radius,
  },
  // ThemedText's `row` type (17, system font); a TextInput can't use ThemedText.
  input: {
    minHeight: Layout.minTouch,
    paddingHorizontal: Spacing.three,
    fontFamily: Fonts.sans,
    fontSize: 17,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
});
