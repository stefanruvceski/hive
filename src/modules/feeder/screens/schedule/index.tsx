import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Group, LinkRow } from '@/components/ui/form-fields';
import { GlassButton } from '@/components/ui/glass-button';
import { Spacing } from '@/constants/theme';
import { toIsoDate } from '@/utils/format-date';
import type { SwipeSide } from '@/utils/swipe';

import { MealRow } from './components/meal-row';
import { PresetsGroup } from './components/presets-group';
import { type Tool, ToolSheet } from './components/tool-sheets';
import { ask } from '../../components/ask';
import { FeederScreen, type FeederView } from '../../components/feeder-screen';
import { dayName } from '../../components/one-day';
import { useApplyPlan, type Wish } from '../../components/use-apply-plan';
import { requestNoticePermission } from '../../data/reminder-notifications';
import { mealIds, minutesOf, type RawMeal, writePlan } from '../../domain/meal-plan';
import { feedsAtAll, mostInADay, portionsLabel, timeOf } from '../../domain/meals';
import { type Override, putBack, shownMeals, type ShownMeal } from '../../domain/overrides';
import { pausePlan, removeMeal, replaceMeal, turned } from '../../domain/plan-edits';

/** Every meal of the feeder, and the tools that change all of them. */
export function FeederSchedule() {
  return (
    <FeederScreen
      id="feeder-schedule"
      title="Schedule"
      trailing={
        <GlassButton
          icon={{ ios: 'plus', android: 'add', web: 'add' }}
          label="Add a meal"
          onPress={() => router.push('/feeder/meal-new')}
          testID="feeder-add-meal"
        />
      }>
      {(view) =>
        view.feeder.plan ? (
          <Schedule view={view} plan={view.feeder.plan} />
        ) : (
          <ThemedText type="hint" testID="feeder-schedule-unread">
            Hive can’t read this feeder’s schedule, so it doesn’t show or change it.
          </ThemedText>
        )
      }
    </FeederScreen>
  );
}

function Schedule({ view, plan }: { view: FeederView; plan: readonly RawMeal[] }) {
  const { feeder, now } = view;
  const { order, overrides, status, settings } = feeder;
  const plain = feeder.plain ?? plan;
  const { apply, saving } = useApplyPlan(feeder);
  const [open, setOpen] = useState<{ id: string; side: SwipeSide } | null>(null);
  const [tool, setTool] = useState<Tool | null>(null);
  const today = toIsoDate(now);
  const ids = mealIds(plan);
  const rows = shownMeals(plan, overrides, order)
    .map((row) => ({ row, id: ids[row.index] ?? String(row.index) }))
    .sort((a, b) => minutesOf(a.row.meal) - minutesOf(b.row.meal));
  const disabled = saving || !status.online || status.signIn;

  /** Ends one-day changes now; everything else about the meal stays. */
  const endNow = async (ending: readonly Override[]) => {
    if (!order || ending.length === 0) return;
    const ids_ = new Set(ending.map(({ id }) => id));
    const { next } = putBack(plan, overrides, now, order, ({ id }) => ids_.has(id));
    if (next) await apply({ next, note: 'Put back a one-day change', ends: ending });
  };

  /** A meal with a change for one day is changed only after that is put back. */
  const free = ({ changes, temporary }: ShownMeal): boolean => {
    const ending = temporary ? [temporary] : changes;
    if (ending.length === 0) return true;
    void ask(
      'This meal has a change for one day',
      'Put it back first, then change the meal.',
      'Put it back',
    ).then((yes) => (yes ? endNow(ending) : undefined));
    return false;
  };

  /** Tools work on the schedule without one-day changes, and so end them. */
  const applyWhole = async ({ next, note }: Pick<Wish, 'next' | 'note'>) => {
    if (
      overrides.length > 0 &&
      !(await ask('One-day changes end', 'What was changed for one day is dropped.', 'Go on'))
    )
      return;
    await apply({ next, note, ends: overrides });
  };

  const pause = async () => {
    const cat = settings.petName || 'The cat';
    const text = `Every meal is turned off. ${cat} gets no scheduled food until you resume, and Hive reminds you every day.`;
    if (!(await ask('Pause the schedule?', text, 'Pause', true))) return;
    await requestNoticePermission().catch(() => false);
    await apply({
      next: pausePlan(plain),
      note: 'Paused',
      ends: overrides,
      paused: { at: now.toISOString(), plan: writePlan(plain) },
    });
  };

  return (
    <>
      <View style={styles.meals}>
        {rows.length === 0 ? (
          <ThemedText themeColor="textSecondary" testID="feeder-schedule-empty">
            The feeder has no meals. Add the first one.
          </ThemedText>
        ) : null}
        {rows.map(({ row, id }) => (
          <MealRow
            key={id}
            row={row}
            id={id}
            order={order}
            dayName={(date) => dayName(date, today)}
            open={open?.id === id ? open.side : null}
            onOpenChange={(side) => setOpen(side ? { id, side } : null)}
            disabled={disabled}
            onPress={() => {
              if (free(row)) router.push({ pathname: '/feeder/meal/[id]', params: { id } });
            }}
            onDelete={() => {
              if (free(row)) {
                void apply({
                  next: removeMeal(plan, row.index),
                  note: `Deleted ${timeOf(row.meal)}`,
                });
              }
            }}
            onToggle={(on) => {
              if (free(row)) {
                void apply({
                  next: replaceMeal(plan, row.index, turned(row.raw, on)),
                  note: `Turned ${timeOf(row.meal)} ${on ? 'on' : 'off'}`,
                });
              }
            }}
          />
        ))}
        <ThemedText type="footnote" testID="feeder-schedule-total">
          {saving ? 'Saving on the feeder…' : `Up to ${portionsLabel(mostInADay(plan))} a day`}
        </ThemedText>
      </View>
      <PresetsGroup
        plan={plain}
        productId={status.productId}
        order={order}
        disabled={disabled}
        onApply={(wish) => void applyWhole(wish)}
      />
      {plan.length > 0 ? (
        <Group title="Tools">
          <LinkRow
            title="Move all meals"
            onPress={() => setTool('move')}
            testID="feeder-tool-move"
          />
          <LinkRow
            title="More or less food"
            onPress={() => setTool('food')}
            testID="feeder-tool-food"
          />
          <LinkRow
            title="Spread evenly"
            onPress={() => setTool('spread')}
            testID="feeder-tool-spread"
          />
          {order ? (
            <LinkRow title="Copy a day" onPress={() => setTool('copy')} testID="feeder-tool-copy" />
          ) : null}
          {feedsAtAll(plan) ? (
            <LinkRow
              title="Pause the schedule"
              onPress={() => {
                if (!disabled) void pause();
              }}
              testID="feeder-pause"
            />
          ) : null}
        </Group>
      ) : null}
      <ToolSheet
        tool={tool}
        plan={plain}
        order={order}
        maxPortions={status.maxPortions}
        onClose={() => setTool(null)}
        onSave={(wish) => {
          setTool(null);
          if (!disabled) void applyWhole(wish);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({ meals: { gap: Spacing.two } });
