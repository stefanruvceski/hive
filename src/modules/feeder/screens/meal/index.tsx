import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Chips, Group, LinkRow, MultiChips } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Layout, Spacing } from '@/constants/theme';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { toIsoDate } from '@/utils/format-date';
import { goBack } from '@/utils/navigation';
import { parseTime } from '@/utils/time';

import { Amount } from '../../components/amount';
import { FeederScreen, type FeederView } from '../../components/feeder-screen';
import { addForDay, changePortions, oneDayHint } from '../../components/one-day';
import { TimeField } from '../../components/time-field';
import { type Applied, useApplyPlan } from '../../components/use-apply-plan';
import {
  daysByte,
  daysLabel,
  runsOn,
  weekdayNames,
  weekdayOf,
  weekdaysOf,
} from '../../domain/day-order';
import { EVERY_DAY, isOn, mealIds, type RawMeal } from '../../domain/meal-plan';
import { momentOf, portionsLabel, timeOf } from '../../domain/meals';
import { shownMeals } from '../../domain/overrides';
import { addMeal, removeMeal, replaceMeal, shifted } from '../../domain/plan-edits';

type Props = {
  /** The meal to change (`mealIds`); null for a new one. */
  id: string | null;
  /** A new meal starts as a copy of this one. */
  from?: string | null;
};

/** One meal: its time, portions, days, and whether it is on. */
export function FeederMeal({ id, from = null }: Props) {
  return (
    <FeederScreen id="feeder-meal" title={id === null ? 'New meal' : 'Meal'} banners={false}>
      {(view) => <OpenMeal view={view} id={id} from={from} />}
    </FeederScreen>
  );
}

type Opened = {
  plan: readonly RawMeal[];
  /** Its place in that plan; null for a new meal. */
  index: number | null;
  meal: RawMeal;
};

function openMeal({ feeder }: FeederView, id: string | null, from: string | null): Opened | null {
  const { plan, overrides, order } = feeder;
  if (!plan) return null;
  const row = shownMeals(plan, overrides, order)[mealIds(plan).indexOf(id ?? from ?? '')];
  if (id === null) return { plan, index: null, meal: row?.meal ?? newMeal };
  // One with a change for a day is opened only after that is put back (the schedule asks).
  if (!row || row.temporary || row.changes.length > 0) return null;
  return { plan, index: row.index, meal: row.meal };
}

/**
 * Finds the meal once, when the screen opens. The feeder is asked again every half minute, and a
 * schedule that changes under the form must not change what the user is saving.
 */
function OpenMeal({
  view,
  id,
  from,
}: {
  view: FeederView;
  id: string | null;
  from: string | null;
}) {
  const [opened] = useState(() => openMeal(view, id, from));
  return opened ? (
    <MealForm view={view} opened={opened} />
  ) : (
    <EmptyState
      title="This meal is no longer here"
      description="The schedule was changed since. Open it again to see it as it is now."
      testID="feeder-meal-gone"
    />
  );
}

const newMeal: RawMeal = { days: EVERY_DAY, hour: 8, minute: 0, portions: 1, enabled: 1 };
const shifts = ['-60', '-30', '-15', '15', '30', '60'] as const;

function MealForm({ view, opened }: { view: FeederView; opened: Opened }) {
  const { feeder, now } = view;
  const { order, status } = feeder;
  const [meal, setMeal] = useState(opened.meal);
  const [today, setToday] = useState(false);
  const { apply, saving } = useApplyPlan(feeder);
  const leave = useConfirmDiscard({ meal, today });
  const isNew = opened.index === null;
  const date = toIsoDate(now);

  const days = order ? weekdaysOf(meal.days, order).map(String) : [];
  const setDays = (weekdays: readonly number[]) =>
    order && setMeal({ ...meal, days: daysByte(weekdays, order, meal.days) });
  const setTime = (time: string) => setMeal({ ...meal, ...parseTime(time) });
  /** Other portions for today only: possible while the meal is still to come today. */
  const canChangeToday =
    order !== null &&
    !isNew &&
    isOn(opened.meal) &&
    runsOn(opened.meal, weekdayOf(now), order) === true &&
    momentOf(date, opened.meal) > now;
  const onlyPortions =
    JSON.stringify({ ...meal, portions: 0 }) === JSON.stringify({ ...opened.meal, portions: 0 });
  const problem =
    (meal.days & EVERY_DAY) === 0
      ? 'Choose at least one day.'
      : today && !isNew && !onlyPortions
        ? 'For today only the portions can be changed.'
        : today && momentOf(date, meal) <= now
          ? 'That time has already passed today.'
          : null;
  const disabled = saving || !status.online || status.signIn;

  const save = async () => {
    const shown = opened.plan;
    const applied =
      today && isNew
        ? await addForDay(feeder, apply, meal, date)
        : today
          ? await changePortions(feeder, apply, opened.meal, meal.portions, date)
          : opened.index === null
            ? await apply({
                shown,
                next: addMeal(shown, meal),
                note: `Added ${describe(meal)}`,
              })
            : await apply({
                shown,
                next: replaceMeal(shown, opened.index, meal),
                note: `Changed ${describe(opened.meal)} to ${describe(meal)}`,
              });
    finish(applied);
  };
  /** Back to the schedule, which shows how it is now; the form stays when nothing was sent. */
  const finish = (applied: Applied) => {
    if (applied !== 'failed' && applied !== 'cancelled') leave(() => goBack());
  };
  const describe = (entry: RawMeal) =>
    [timeOf(entry), portionsLabel(entry.portions), daysLabel(entry, order), ...(isOn(entry) ? [] : ['off'])].join(', '); // prettier-ignore

  return (
    <>
      <Group>
        <TimeField label="Time" value={timeOf(meal)} onChange={setTime} testID="feeder-meal-time" />
        {today ? null : (
          <Chips
            label="Earlier or later"
            options={shifts.map((value) => ({
              value,
              label: `${value.startsWith('-') ? '−' : '+'}${value.replace('-', '')} min`,
              disabled: shifted(meal, Number(value)) === null,
            }))}
            value={null}
            onChange={(value) => setMeal(shifted(meal, Number(value)) ?? meal)}
            idPrefix="feeder-meal-shift"
          />
        )}
        <Amount
          label="Portions"
          value={meal.portions}
          max={status.maxPortions}
          onChange={(portions) => setMeal({ ...meal, portions })}
          testID="feeder-meal-portions"
        />
      </Group>
      {order && (isNew || canChangeToday) ? (
        <Group>
          <View style={styles.switchRow}>
            <ThemedText style={styles.grow}>
              {isNew ? 'Only today' : 'Portions only for today'}
            </ThemedText>
            <ToggleSwitch
              value={today}
              onValueChange={setToday}
              label={isNew ? 'Only today' : 'Portions only for today'}
              testID="feeder-meal-today"
            />
          </View>
          {today ? <ThemedText type="footnote">{oneDayHint(date)}</ThemedText> : null}
        </Group>
      ) : null}
      {today ? null : (
        <Group title="Days">
          {order ? (
            <>
              <Chips
                label="Days"
                options={[
                  { value: 'all', label: 'Every day' },
                  { value: 'week', label: 'Weekdays' },
                  { value: 'end', label: 'Weekend' },
                ]}
                value={
                  ({ 'Every day': 'all', Weekdays: 'week', Weekend: 'end' } as const)[
                    daysLabel(meal, order)
                  ] ?? null
                }
                onChange={
                  (value) =>
                  setDays(value === 'all' ? [0, 1, 2, 3, 4, 5, 6] : value === 'week' ? [0, 1, 2, 3, 4] : [5, 6]) // prettier-ignore
                }
                idPrefix="feeder-days"
              />
              <MultiChips
                label="Days of the week"
                options={weekdayNames.map((label, day) => ({ value: String(day), label }))}
                value={days}
                onToggle={(day) =>
                  setDays(
                    (days.includes(day) ? days.filter((d) => d !== day) : [...days, day]).map(
                      Number,
                    ),
                  )
                }
                idPrefix="feeder-day"
              />
            </>
          ) : (
            <ThemedText testID="feeder-meal-days">{daysLabel(meal, order)}</ThemedText>
          )}
          <View style={styles.switchRow}>
            <ThemedText style={styles.grow}>On</ThemedText>
            <ToggleSwitch
              value={isOn(meal)}
              onValueChange={(on) => setMeal({ ...meal, enabled: on ? 1 : 0 })}
              label="Meal is on"
              testID="feeder-meal-on"
            />
          </View>
        </Group>
      )}
      {problem ? (
        <ThemedText type="hint" role="alert" testID="feeder-meal-problem">
          {problem}
        </ThemedText>
      ) : null}
      {status.online ? null : (
        <ThemedText type="hint" testID="feeder-meal-offline">
          The feeder is offline, so nothing can be saved now.
        </ThemedText>
      )}
      <PrimaryButton
        label={saving ? 'Saving on the feeder…' : 'Save'}
        disabled={disabled || problem !== null}
        onPress={() => void save()}
        testID="feeder-meal-save"
      />
      {opened.index === null ? null : (
        <Group>
          <LinkRow
            title="Duplicate"
            onPress={() =>
              router.replace({
                pathname: '/feeder/meal-new',
                params: { from: mealIds(opened.plan)[opened.index ?? 0] ?? '' },
              })
            }
            testID="feeder-meal-duplicate"
          />
          <LinkRow
            title="Delete meal"
            onPress={() => {
              if (disabled) return;
              void apply({
                shown: opened.plan,
                next: removeMeal(opened.plan, opened.index ?? -1),
                note: `Deleted ${describe(opened.meal)}`,
              }).then(finish);
            }}
            testID="feeder-meal-delete"
          />
        </Group>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    minHeight: Layout.minTouchAndroid,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  grow: { flex: 1 },
});
