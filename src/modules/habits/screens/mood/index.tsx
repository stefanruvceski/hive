import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { DateField } from '@/components/ui/date-field';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { SaveButton } from '@/components/ui/save-button';
import { SegmentedControl, type SegmentedOption } from '@/components/ui/segmented-control';
import { showSnackbar } from '@/components/ui/snackbar';
import { Fonts, Layout, Spacing } from '@/constants/theme';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useFormatDate } from '@/hooks/use-format-date';
import { useTheme } from '@/hooks/use-theme';
import { useToday } from '@/hooks/use-today';
import { tapHaptic } from '@/lib/haptics';

import { useMoodEntries, useSaveMood } from '../../data/mood-queries';
import {
  canSaveMood,
  hasOlderEntries,
  historyDays,
  isMoodChanged,
  type MoodEntry,
  moodFaces,
  noteLimit,
  recentEntries,
} from '../../domain/mood';
import { TextButton } from '../home/components/text-button';
import { FormGroup } from '../new/components/form-group';

const motivationOptions: readonly SegmentedOption<string>[] = ['1', '2', '3', '4', '5'].map(
  (value) => ({ value, label: value }),
);

const faceFor = (mood: number) => moodFaces.find((face) => face.value === mood);

/** Daily mood and motivation: one day's entry on top, the days before it below. */
export function HabitsMood() {
  const { data, isError, error, refetch } = useMoodEntries();
  const today = useToday();
  // The day in the form; null = today. A started draft pins its day, so it does not turn into an
  // empty form for the next day at midnight.
  const [picked, setPicked] = useState<string | null>(null);
  // Counts saves: the form starts over from what was saved, with nothing left to discard.
  const [saves, setSaves] = useState(0);
  const save = useSaveMood((date) => {
    setSaves((count) => count + 1);
    if (date === today) setPicked(null);
    showSnackbar({ message: 'Saved' });
  });

  // Data first: a failed refetch does not take the form away (07 §1).
  if (!data) {
    return (
      <ModuleScreen id="habits-mood" title="Mood">
        {isError ? (
          <ErrorState error={error} onRetry={refetch} testID="habits-mood-load-error" />
        ) : (
          <LoadingState testID="habits-mood-loading" />
        )}
      </ModuleScreen>
    );
  }
  const date = picked ?? today;
  // Mounted once the entries are loaded: the draft starts from the entry of its day.
  return (
    <MoodDraft
      key={`${date}-${saves}`}
      date={date}
      today={today}
      entry={data.find((item) => item.date === date)}
      entries={data}
      onStart={() => setPicked(date)}
      onPickDate={(next) => setPicked(next >= today ? null : next)}
      onSave={save.mutate}
      isSaving={save.isPending}
      isError={save.isError}
    />
  );
}

function MoodDraft({
  date,
  today,
  entry,
  entries,
  onStart,
  onPickDate,
  onSave,
  isSaving,
  isError,
}: {
  date: string;
  today: string;
  entry: MoodEntry | undefined;
  entries: readonly MoodEntry[];
  /** Something was changed in the form. */
  onStart: () => void;
  onPickDate: (date: string) => void;
  onSave: (draft: { date: string; mood: number; motivation: number; note: string }) => void;
  isSaving: boolean;
  isError: boolean;
}) {
  const theme = useTheme();
  const formatDate = useFormatDate();
  // The draft lives here until Save (07 §7); a failed save keeps it.
  const [mood, setMood] = useState<number | null>(entry?.mood ?? null);
  const [motivation, setMotivation] = useState<number | null>(entry?.motivation ?? null);
  const [note, setNote] = useState(entry?.note ?? '');
  useConfirmDiscard({ mood, motivation, note });

  const submit = () => {
    if (mood === null || motivation === null) return;
    onSave({ date, mood, motivation, note });
  };
  /** Another day replaces the form, so a started one asks first, as leaving the screen does. */
  const pickDate = (next: string) => {
    if (next === date) return;
    if (!isMoodChanged({ mood, motivation, note }, entry)) return onPickDate(next);
    Alert.alert('Discard changes?', 'What you changed here is not saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => onPickDate(next) },
    ]);
  };

  const valid = canSaveMood({ mood, motivation }) && !isSaving;

  return (
    <ModuleScreen
      id="habits-mood"
      title="Mood"
      trailing={<SaveButton onPress={submit} disabled={!valid} testID="habits-mood-save" />}>
      <FormGroup padded testID="habits-mood-day-group">
        <DateField value={date} onChange={pickDate} label="Day" testID="habits-mood-day" />
        {date !== today && (
          <TextButton
            label="Back to today"
            onPress={() => pickDate(today)}
            testID="habits-mood-today"
          />
        )}
      </FormGroup>

      <FormGroup
        title={
          date === today ? 'How do you feel today?' : `How did you feel on ${formatDate(date)}?`
        }
        padded
        testID="habits-mood-mood-group">
        <View role="radiogroup" aria-label="Mood" style={styles.faces} testID="habits-mood-faces">
          {moodFaces.map((face) => {
            const selected = face.value === mood;
            return (
              <Pressable
                key={face.value}
                role="radio"
                aria-checked={selected}
                aria-label={face.label}
                onPress={() => {
                  tapHaptic();
                  onStart();
                  setMood(face.value);
                }}
                testID={`habits-mood-face-${face.value}`}
                style={({ pressed }) => [
                  styles.face,
                  selected && [
                    styles.selected,
                    {
                      backgroundColor: theme.segmentSelected,
                      borderColor: theme.segmentSelectedBorder,
                    },
                  ],
                  pressFade(pressed),
                ]}>
                <ThemedText aria-hidden>{face.emoji}</ThemedText>
              </Pressable>
            );
          })}
        </View>
      </FormGroup>

      <FormGroup title="Motivation" padded testID="habits-mood-motivation-group">
        <SegmentedControl
          label="Motivation"
          options={motivationOptions}
          value={motivation === null ? '' : String(motivation)}
          onChange={(value) => {
            onStart();
            setMotivation(Number(value));
          }}
          testID="habits-mood-motivation"
        />
      </FormGroup>

      <FormGroup title="Note" testID="habits-mood-note-group">
        <View style={styles.noteRow}>
          {/* RN TextInput: @expo/ui's TextInput has no Jest implementation (checkpoint B). */}
          <TextInput
            value={note}
            onChangeText={(text) => {
              onStart();
              setNote(text);
            }}
            placeholder="Optional"
            placeholderTextColor={theme.textQuaternary}
            selectionColor={theme.accent}
            cursorColor={theme.accent}
            aria-label="Note"
            maxLength={noteLimit}
            multiline
            style={[styles.input, { color: theme.text }]}
            testID="habits-mood-note"
          />
        </View>
      </FormGroup>

      {isError && (
        <ThemedText
          type="footnote"
          themeColor="danger"
          role="alert"
          style={styles.inset}
          testID="habits-mood-error">
          {"Couldn't save. Try again."}
        </ThemedText>
      )}
      <History entries={entries} today={today} onPick={pickDate} />
    </ModuleScreen>
  );
}

/** The days before today; tapping one opens it in the form. */
function History({
  entries,
  today,
  onPick,
}: {
  entries: readonly MoodEntry[];
  today: string;
  onPick: (date: string) => void;
}) {
  const formatDate = useFormatDate();
  const ripple = useRipple();
  const [days, setDays] = useState(historyDays);
  const shown = recentEntries(entries, today, days);
  const older = hasOlderEntries(entries, today, days);
  if (shown.length === 0 && !older) return null;
  return (
    <FormGroup title={`Last ${days} days`} testID="habits-mood-history">
      {shown.map((item) => (
        <Pressable
          key={item.date}
          role="button"
          accessibilityHint="Opens this day to change it"
          onPress={() => onPick(item.date)}
          android_ripple={ripple}
          style={({ pressed }) => [styles.historyRow, pressFade(pressed)]}
          testID={`habits-mood-history-${item.date}`}>
          <ThemedText type="row">{formatDate(item.date)}</ThemedText>
          <ThemedText type="row">
            {faceFor(item.mood)?.emoji} · {item.motivation}/5
          </ThemedText>
          {item.note !== null && <ThemedText type="footnote">{item.note}</ThemedText>}
        </Pressable>
      ))}
      {older && (
        <TextButton
          label="Show older"
          onPress={() => setDays(days + historyDays)}
          testID="habits-mood-older"
        />
      )}
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  faces: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  face: {
    minWidth: Layout.minTouchAndroid,
    minHeight: Layout.minTouchAndroid,
    borderRadius: Layout.listRow.icon.radius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: {
    borderWidth: 1,
  },
  noteRow: {
    minHeight: Layout.listRow.minHeight,
    paddingHorizontal: Layout.listRow.paddingHorizontal,
    justifyContent: 'center',
  },
  // ThemedText's `row` type (17, system font); a TextInput can't use ThemedText.
  input: {
    fontFamily: Fonts.sans,
    fontSize: 17,
    paddingVertical: Spacing.two,
  },
  inset: {
    marginHorizontal: Layout.listRow.paddingHorizontal,
  },
  historyRow: {
    minHeight: Layout.listRow.minHeight,
    paddingHorizontal: Layout.listRow.paddingHorizontal,
    paddingVertical: Spacing.two,
    gap: Spacing.half,
  },
});
