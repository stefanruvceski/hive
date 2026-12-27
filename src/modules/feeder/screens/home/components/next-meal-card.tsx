import { useEffect, useEffectEvent } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Group } from '@/components/ui/form-fields';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { serviceMessage } from '@/lib/service-error';
import { toIsoDate } from '@/utils/format-date';

import { ask } from '../../../components/ask';
import type { FeederView } from '../../../components/feeder-screen';
import { dayName, skipMeals } from '../../../components/one-day';
import { useApplyPlan } from '../../../components/use-apply-plan';
import { useFeedNow } from '../../../data/feed-queries';
import { mealHex, type RawMeal } from '../../../domain/meal-plan';
import {
  countdown,
  mealsOn,
  momentOf,
  nextMeal,
  portionsLabel,
  timeOf,
} from '../../../domain/meals';
import { shownMeals } from '../../../domain/overrides';

type Props = {
  view: FeederView;
  plan: readonly RawMeal[];
  /** From the widget: asks at once whether to skip it. */
  skip: boolean;
  onAsked: () => void;
};

/** Does once, when it appears, what a link came for. */
function AtOnce({ run }: { run: () => void }) {
  const start = useEffectEvent(run);
  useEffect(() => start(), []);
  return null;
}

/** The next meal, how long until it, and what can be done with it today. */
export function NextMealCard({ view, plan, skip, onAsked }: Props) {
  const { feeder, now } = view;
  const { order, overrides, status } = feeder;
  const { apply, saving } = useApplyPlan(feeder);
  const feed = useFeedNow();
  const guard = useSubmitGuard();
  const next = nextMeal(plan, now, order);
  /** Used up first: the answer may take a while, and the same link has to work again. */
  const cannotSkip = () => {
    onAsked();
    showSnackbar({ message: 'There is no meal that can be skipped now.', tone: 'error' });
  };
  if (!next) {
    return (
      <Group title="Next meal">
        {skip ? <AtOnce run={cannotSkip} /> : null}
        <ThemedText testID="feeder-next">No meal is on</ThemedText>
      </Group>
    );
  }
  const today = toIsoDate(now);
  const day = dayName(next.date, today);
  const rows = shownMeals(plan, overrides, order);
  /** The meal without its one-day changes; null for one that is itself only for a day. */
  const own = (meal: RawMeal) => {
    const row = rows.find(({ raw }) => mealHex(raw) === mealHex(meal));
    return row && !row.temporary ? row.meal : null;
  };
  const meal = own(next.meal);
  const rest = mealsOn(plan, today, order)
    .filter((entry) => momentOf(today, entry) > now)
    .flatMap((entry) => own(entry) ?? []);
  const portions = next.meal.portions;

  const feedItNow = () =>
    guard((release) => {
      const run = async () => {
        if (!meal) return;
        const text = `The feeder gives ${portionsLabel(portions)} now, and the ${timeOf(next.meal)} meal is skipped ${day}.`;
        if (!(await ask('Feed the next meal now?', text, 'Feed now'))) return;
        const fed = await feed.mutateAsync(portions);
        // Skipping a meal that may not have come early would leave the cat without it.
        if (fed.state !== 'sent') {
          showSnackbar({
            message: `Hive doesn’t know whether the feeder got this. Check the bowl. The ${timeOf(next.meal)} meal is still on.`,
            tone: 'error',
          });
          return;
        }
        const skipped = await skipMeals(feeder, apply, [meal], next.date, today, true);
        if (skipped === 'failed' || skipped === 'cancelled' || skipped === 'changed-elsewhere') {
          showSnackbar({
            message: `Fed. The ${timeOf(next.meal)} meal could not be skipped, so it still comes.`,
            tone: 'error',
          });
        }
      };
      run()
        .catch((error: unknown) =>
          showSnackbar({ message: serviceMessage(error, 'Tuya'), tone: 'error' }),
        )
        .finally(release);
    });

  const busy = saving || feed.isPending || !status.online || status.signIn;
  const skipIt = () => {
    if (meal) void skipMeals(feeder, apply, [meal], next.date, today);
  };
  const askToSkip = () => {
    onAsked();
    skipIt();
  };
  return (
    <Group title="Next meal">
      {skip ? <AtOnce run={order && meal && !busy ? askToSkip : cannotSkip} /> : null}
      <View style={styles.time}>
        <ThemedText type="number" testID="feeder-next">
          {timeOf(next.meal)}
        </ThemedText>
        <ThemedText themeColor="textSecondary" testID="feeder-next-in">
          {next.date === today ? countdown(next.at, now) : day}
        </ThemedText>
      </View>
      <ThemedText type="hint">{portionsLabel(portions)}</ThemedText>
      {order && meal ? (
        <View style={styles.actions}>
          <TextButton
            label="Skip it"
            align="start"
            disabled={busy}
            onPress={skipIt}
            testID="feeder-skip-next"
          />
          <TextButton
            label="Feed it now"
            align="start"
            disabled={busy}
            onPress={feedItNow}
            testID="feeder-feed-next"
          />
          {rest.length > 1 ? (
            <TextButton
              label="Skip the rest of today"
              align="start"
              disabled={busy}
              onPress={() => void skipMeals(feeder, apply, rest, today, today)}
              testID="feeder-skip-rest"
            />
          ) : null}
        </View>
      ) : null}
    </Group>
  );
}

const styles = StyleSheet.create({
  time: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: Spacing.two },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.four },
});
