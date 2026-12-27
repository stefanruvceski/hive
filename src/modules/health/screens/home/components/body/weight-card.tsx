import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { DateField } from '@/components/ui/date-field';
import { FormError } from '@/components/ui/form-error';
import { Field } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';

import { Card } from '../../../../components/card';
import { Chart } from '../../../../components/chart';
import { useSetWeight } from '../../../../data/health-queries';
import { useShareWeight } from '../../../../data/watch-queries';
import { addDays, dateShort } from '../../../../domain/days';
import { between, type HealthData } from '../../../../domain/health-data';
import { formatKg, formatSigned, readKg } from '../../../../domain/numbers';
import { goalDate, weightPerWeek, weightTrend } from '../../../../domain/progress';

type Props = { data: HealthData; today: string };

/** The weight now, where it is going, and adding one. */
export function WeightCard({ data, today }: Props) {
  const [adding, setAdding] = useState(false);
  const share = useShareWeight();
  const saved = (entry: { date: string; kg: number | null }) => {
    setAdding(false);
    if (entry.kg === null) return;
    share.mutate(
      { athlete: data.prefs.intervalsAthlete, date: entry.date, kg: entry.kg },
      {
        onError: () =>
          showSnackbar({ message: 'Saved here, but not at intervals.icu.', tone: 'error' }),
      },
    );
  };
  const trend = weightTrend(data.weights);
  const now = trend.at(-1);
  const perWeek = weightPerWeek(trend, today);
  const goal = data.prefs.targets.weightGoalKg;
  const reached = now && goal !== null ? goalDate(now.kg, goal, perWeek, today) : null;
  const recent = between(trend, addDays(today, -90), today);
  const latest = data.weights.at(-1);

  return (
    <Card title="Weight" value={latest ? formatKg(latest.kg) : undefined} testID="health-weight">
      {now ? (
        <>
          <Chart
            kind="line"
            entries={recent.map((point) => ({
              key: point.date,
              label: `${dateShort(point.date)}, seven-day average`,
              value: point.kg,
            }))}
            format={formatKg}
            tint="health"
            goal={goal === null ? null : { value: goal, label: 'goal' }}
            label="Weight, last three months"
            from={dateShort(recent[0]?.date ?? today)}
            to={dateShort(recent.at(-1)?.date ?? today)}
            testID="health-weight-chart"
          />
          <ThemedText type="hint">
            {[
              perWeek === null
                ? 'A few more weigh-ins show where it is going.'
                : `${formatSigned(perWeek, 'kg')} a week.`,
              reached
                ? `At this pace you reach ${formatKg(goal ?? 0)} on ${dateShort(reached)}.`
                : '',
            ].join(' ')}
          </ThemedText>
        </>
      ) : (
        <ThemedText type="hint">
          Weigh in before breakfast, a few times a week. Health shows the trend, not the noise.
        </ThemedText>
      )}
      <TextButton
        label="Add weight"
        align="start"
        onPress={() => setAdding(true)}
        testID="health-weight-add"
      />
      <BottomSheet visible={adding} onClose={() => setAdding(false)} id="health-weight">
        {adding ? <WeightForm data={data} today={today} onSaved={saved} /> : null}
      </BottomSheet>
    </Card>
  );
}

type WeightFormProps = Props & {
  /** `kg` is null when the day's weight was deleted. */
  onSaved: (entry: { date: string; kg: number | null }) => void;
};

function WeightForm({ data, today, onSaved }: WeightFormProps) {
  const save = useSetWeight();
  const guard = useSubmitGuard();
  const [date, setDate] = useState(today);
  const [text, setText] = useState('');
  const kg = readKg(text);
  const existing = data.weights.find((weight) => weight.date === date);
  const store = (value: number | null) => {
    const entry = { date, kg: value };
    guard((release) => save.mutate(entry, { onSuccess: () => onSaved(entry), onError: release }));
  };
  return (
    <View style={styles.form}>
      <Field
        label="Weight in kg"
        value={text}
        onChangeText={setText}
        keyboardType="decimal-pad"
        placeholder={existing ? String(existing.kg) : '82,4'}
        autoFocus
        error={text !== '' && kg === null ? 'Between 20 and 400 kg.' : undefined}
        testID="health-weight-kg"
      />
      <DateField label="Day" value={date} onChange={setDate} testID="health-weight-date" />
      {date > today ? (
        <ThemedText type="hint" role="alert" testID="health-weight-future">
          That day has not come yet. Pick today or an earlier one.
        </ThemedText>
      ) : null}
      {save.isError ? (
        <FormError message="Could not be saved. Try again." testID="health-weight-error" />
      ) : null}
      <PrimaryButton
        label="Save"
        onPress={() => store(kg)}
        disabled={kg === null || date > today || save.isPending}
        testID="health-weight-save"
      />
      {existing ? (
        <TextButton
          label={`Delete ${formatKg(existing.kg)}`}
          destructive
          onPress={() => store(null)}
          testID="health-weight-delete"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: Spacing.three } });
