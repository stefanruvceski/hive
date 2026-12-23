import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Spacing } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { isIsoDate } from '@/utils/iso-date';
import { firstParam } from '@/utils/route-params';

import { PlanDayCard } from './components/plan-day-card';
import { Card } from '../../components/card';
import { HealthPage } from '../../components/health-page';
import { hasOwnPlan, useMark, useSavePlan } from '../../data/health-queries';
import { addDays, mondayOf, weekRange } from '../../domain/days';
import { type HealthData, planOfWeek } from '../../domain/health-data';
import { shiftPlan, strengthRules, swapDays } from '../../domain/plan';
import { deloadReason } from '../../domain/recovery';
import { isStrength, type PlanDay } from '../../domain/types';
import { openNewWorkouts } from '../links';

type Which = 'this' | 'next' | 'default';

/** The plan of this week, of the next one, or of every week from now on. */
export function PlanScreen() {
  const today = useToday();
  const asked = firstParam(useLocalSearchParams().week);
  const thisMonday = mondayOf(today);
  const [which, setWhich] = useState<Which>(
    asked && isIsoDate(asked) && asked > thisMonday ? 'next' : 'this',
  );
  return (
    <HealthPage id="health-plan" title="Plan">
      {(data) => (
        <>
          <SegmentedControl
            label="Which week"
            options={[
              { value: 'this', label: 'This week' },
              { value: 'next', label: 'Next week' },
              { value: 'default', label: 'Every week' },
            ]}
            value={which}
            onChange={setWhich}
            testID="health-plan-which"
          />
          <WeekPlan
            key={which}
            data={data}
            monday={
              which === 'default' ? null : which === 'this' ? thisMonday : addDays(thisMonday, 7)
            }
          />
        </>
      )}
    </HealthPage>
  );
}

function WeekPlan({ data, monday }: { data: HealthData; monday: string | null }) {
  const save = useSavePlan();
  const mark = useMark();
  const [moving, setMoving] = useState<number | null>(null);
  const plan = monday === null ? data.plan : planOfWeek(data, monday);
  const week = monday ?? 'default';
  const store = (days: readonly PlanDay[], message?: string) =>
    save.mutate(
      { week, days },
      {
        onSuccess: () => {
          if (!message) return;
          showSnackbar({
            message,
            actionLabel: 'Undo',
            onAction: () => save.mutate({ week, days: plan }),
          });
        },
        onError: () => showSnackbar({ message: 'The plan was not saved.', tone: 'error' }),
      },
    );
  const pick = (weekday: number) => {
    if (moving === null) {
      setMoving(weekday);
      return;
    }
    setMoving(null);
    if (moving !== weekday) store(swapDays(plan, moving, weekday), 'Swapped.');
  };
  const reason = monday === null ? null : deloadReason(data, monday);
  const lighter = monday !== null && data.deloadWeeks.has(monday);

  return (
    <>
      <ThemedText type="hint">
        {moving !== null
          ? 'Now pick the day to swap it with.'
          : monday === null
            ? 'Used for every week that has no plan of its own.'
            : `${weekRange(monday)}. Changes stay in this week.`}
      </ThemedText>
      {plan.map((day) => (
        <PlanDayCard
          key={day.weekday}
          day={day}
          moving={moving}
          onMove={() => pick(day.weekday)}
          onChange={(next) =>
            store(plan.map((entry) => (entry.weekday === next.weekday ? next : entry)))
          }
        />
      ))}
      <View style={styles.actions}>
        <TextButton
          label="Move all a day later"
          onPress={() => store(shiftPlan(plan, 1), 'Everything is a day later.')}
          testID="health-plan-later"
        />
        <TextButton
          label="A day earlier"
          onPress={() => store(shiftPlan(plan, -1), 'Everything is a day earlier.')}
          testID="health-plan-earlier"
        />
        {monday !== null && hasOwnPlan(data, monday) ? (
          <TextButton
            label="Back to the usual plan"
            onPress={() => store([], 'The usual plan is back.')}
            testID="health-plan-reset"
          />
        ) : null}
      </View>
      {monday !== null ? (
        <Card testID="health-plan-deload">
          <View style={styles.row}>
            <View style={styles.text}>
              <ThemedText type="action">Lighter week</ThemedText>
              <ThemedText type="hint">
                {reason ?? 'Workouts start with about 70% of your usual bells.'}
              </ThemedText>
            </View>
            <ToggleSwitch
              label="Lighter week"
              value={lighter}
              onValueChange={(on) => mark.mutate({ kind: 'deload', key: monday, on })}
              testID="health-plan-lighter"
            />
          </View>
        </Card>
      ) : null}
      {monday !== null && plan.some((day) => isStrength(day.kind)) ? (
        <Card
          title="Bored of the same exercises?"
          about="Say what you would like to change, and Claude puts together new strength workouts."
          testID="health-plan-new-workouts">
          <TextButton
            label="Change the workouts"
            align="start"
            onPress={() => openNewWorkouts(monday)}
            testID="health-plan-new-workouts-open"
          />
        </Card>
      ) : null}
      <Card title="How strength days work" testID="health-plan-rules">
        {strengthRules.map((rule) => (
          <ThemedText key={rule} type="hint">
            {rule}
          </ThemedText>
        ))}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: Spacing.half },
});
