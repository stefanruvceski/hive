import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Chips, Field } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Spacing } from '@/constants/theme';

import { Card } from '../../../components/card';
import { weekdayShort } from '../../../domain/days';
import { type DayKind, dayKindNames, dayKinds, type PlanDay } from '../../../domain/types';

type Props = {
  day: PlanDay;
  /** The weekday picked up for a swap. */
  moving: number | null;
  onMove: () => void;
  onChange: (day: PlanDay) => void;
};

/** "6:05" and "0605" are times too; null for what is not one. */
export function readTime(text: string): string | null {
  const [, hour, minute] = /^(\d{1,2})[:.]?(\d{2})$/.exec(text.trim()) ?? [];
  if (hour === undefined || minute === undefined) return null;
  if (Number(hour) > 23 || Number(minute) > 59) return null;
  return `${hour.padStart(2, '0')}:${minute}`;
}

export function PlanDayCard({ day, moving, onMove, onChange }: Props) {
  const [editing, setEditing] = useState(false);
  return (
    <Card testID={`health-plan-day-${day.weekday}`}>
      <View style={styles.row}>
        <View style={styles.text}>
          <ThemedText type="label" themeColor="textTertiary">
            {weekdayShort(day.weekday)}
          </ThemedText>
          <ThemedText type="action">{day.title}</ThemedText>
          <ThemedText type="hint">
            {[day.time, day.sauna ? 'sauna' : null, day.note].filter(Boolean).join(', ')}
          </ThemedText>
        </View>
        <TextButton
          label={moving === null ? 'Swap' : moving === day.weekday ? 'Cancel' : 'Swap here'}
          onPress={onMove}
          testID={`health-plan-day-${day.weekday}-swap`}
        />
        {moving === null ? (
          <TextButton
            label="Edit"
            onPress={() => setEditing(true)}
            testID={`health-plan-day-${day.weekday}-edit`}
          />
        ) : null}
      </View>
      <BottomSheet visible={editing} onClose={() => setEditing(false)} id="health-plan-day">
        {editing ? (
          <DayForm
            day={day}
            onSave={(next) => {
              setEditing(false);
              onChange(next);
            }}
          />
        ) : null}
      </BottomSheet>
    </Card>
  );
}

function DayForm({ day, onSave }: { day: PlanDay; onSave: (day: PlanDay) => void }) {
  const [kind, setKind] = useState<DayKind>(day.kind);
  const [title, setTitle] = useState(day.title);
  const [time, setTime] = useState(day.time);
  const [sauna, setSauna] = useState(day.sauna);
  const [note, setNote] = useState(day.note);
  const clock = readTime(time);
  const choose = (next: DayKind) => {
    // A name the user did not write follows the kind.
    if (title === day.title || title === dayKindNames[kind]) setTitle(dayKindNames[next]);
    setKind(next);
  };
  return (
    <View style={styles.form}>
      <Chips
        label="What the day is for"
        options={dayKinds.map((value) => ({ value, label: dayKindNames[value] }))}
        value={kind}
        onChange={choose}
        idPrefix="health-kind"
      />
      <Field
        label="Name"
        value={title}
        onChangeText={setTitle}
        maxLength={60}
        error={title.trim() === '' ? 'The day needs a name.' : undefined}
        testID="health-day-title"
      />
      <Field
        label="Time"
        value={time}
        onChangeText={setTime}
        keyboardType="numbers-and-punctuation"
        placeholder="06:00"
        error={clock === null ? 'Like 06:00.' : undefined}
        testID="health-day-time"
      />
      <Field label="Note" value={note} onChangeText={setNote} testID="health-day-note" />
      <View style={styles.row}>
        <ThemedText style={styles.text}>Sauna after</ThemedText>
        <ToggleSwitch
          label="Sauna after"
          value={sauna}
          onValueChange={setSauna}
          testID="health-day-sauna"
        />
      </View>
      <PrimaryButton
        label="Save"
        disabled={clock === null || title.trim() === ''}
        onPress={() =>
          clock &&
          onSave({ ...day, kind, title: title.trim(), time: clock, sauna, note: note.trim() })
        }
        testID="health-day-save"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: Spacing.half },
  form: { gap: Spacing.three },
});
