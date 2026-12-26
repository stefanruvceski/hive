import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';

import { Card } from '../../../../components/card';
import { type Level, useLevelColor } from '../../../../components/level-dot';
import { sleepScoreOn } from '../../../../components/sleep-score';
import { Stat, Stats } from '../../../../components/stat';
import { useSavePlan } from '../../../../data/health-queries';
import { analyzeDay } from '../../../../domain/analysis';
import { dayLong, mondayOf, weekdayOf, weekOf } from '../../../../domain/days';
import { type HealthData, planOfWeek } from '../../../../domain/health-data';
import { formatHours } from '../../../../domain/numbers';
import { swapDays } from '../../../../domain/plan';
import { type Readiness, recoveryOn, restDayToSwap } from '../../../../domain/recovery';
import { scoreWord } from '../../../../domain/sleep';

const words: Record<Readiness, string> = { good: 'Good', normal: 'Normal', low: 'Low' };

type Props = { data: HealthData; today: string; canSwap?: boolean };

/** How ready the body is, why, and a way out of a hard day after a bad night. */
export function RecoveryCard({ data, today, canSwap = false }: Props) {
  const recovery = recoveryOn(data, today);
  const save = useSavePlan();
  const colorOf = useLevelColor();
  if (!recovery) return null;
  const { day, readiness, reason, hrvBaseline, restingBaseline } = recovery;
  const monday = mondayOf(today);
  const plan = planOfWeek(data, monday);
  const weekday = weekdayOf(today);
  const open = analyzeDay(data, today, today).status === 'open';
  const other = canSwap && open && readiness === 'low' ? restDayToSwap(plan, weekday) : null;
  const level: Level = readiness;
  const score = sleepScoreOn(data, today);
  const usual = (value: number | null) => (value === null ? null : `usually ${Math.round(value)}`);

  return (
    <Card testID="health-recovery">
      <View style={styles.heading}>
        <ThemedText type="section" role="heading">
          Ready to train
        </ThemedText>
        <ThemedText type="stateTitle" style={{ color: colorOf(level) }} testID="health-readiness">
          {words[readiness]}
        </ThemedText>
      </View>
      <ThemedText type="hint">{reason}</ThemedText>
      <Stats>
        {day.hrv !== null ? (
          <Stat
            label="HRV"
            value={String(Math.round(day.hrv))}
            unit="ms"
            note={usual(hrvBaseline)}
          />
        ) : null}
        {day.restingHr !== null ? (
          <Stat
            label="Resting HR"
            value={String(Math.round(day.restingHr))}
            unit="bpm"
            note={usual(restingBaseline)}
          />
        ) : null}
        {day.sleepSeconds !== null ? (
          <Stat label="Sleep" value={formatHours(day.sleepSeconds)} />
        ) : null}
        {score === null ? null : (
          <Stat
            label="Sleep score"
            value={String(score)}
            unit="of 100"
            note={scoreWord(score)}
            testID="health-recovery-score"
          />
        )}
      </Stats>
      {other ? (
        <TextButton
          label={`Swap with ${dayLong(weekOf(monday)[other.weekday - 1] ?? today)}`}
          align="start"
          disabled={save.isPending}
          onPress={() =>
            save.mutate(
              { week: monday, days: swapDays(plan, weekday, other.weekday) },
              {
                onSuccess: () =>
                  showSnackbar({
                    message: 'Swapped. Rest today.',
                    actionLabel: 'Undo',
                    onAction: () => save.mutate({ week: monday, days: plan }),
                  }),
                onError: () => showSnackbar({ message: 'The plan was not saved.', tone: 'error' }),
              },
            )
          }
          testID="health-swap"
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: Spacing.three,
  },
});
