import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Group } from '@/components/ui/form-fields';
import { Layout, Spacing } from '@/constants/theme';
import { toIsoDate } from '@/utils/format-date';

import type { FeederView } from '../../../components/feeder-screen';
import { byHandSince, wasReported } from '../../../domain/history';
import type { RawMeal } from '../../../domain/meal-plan';
import {
  hasUnknownDays,
  mealsOn,
  momentOf,
  portionsLabel,
  portionsOf,
  timeOf,
} from '../../../domain/meals';
import { shownMeals } from '../../../domain/overrides';

/**
 * Today's meals. One that has passed is "Scheduled": Hive was mostly closed then and can't say that
 * it was given. "Reported" is only for one it saw the feeder report.
 */
export function TodayCard({ view, plan }: { view: FeederView; plan: readonly RawMeal[] }) {
  const { feeder, log, now } = view;
  const today = toIsoDate(now);
  const meals = mealsOn(plan, today, feeder.order);
  const byHand = byHandSince(log, today);
  const skipped = shownMeals(plan, feeder.overrides, feeder.order).filter(({ changes }) =>
    changes.some(({ kind, date }) => kind === 'skip' && date === today),
  );
  const status = (meal: RawMeal) => {
    if (wasReported(meal, today, log)) return 'Reported';
    return momentOf(today, meal) <= now ? 'Scheduled' : 'Coming';
  };
  return (
    <Group title="Today">
      {meals.length === 0 ? (
        <ThemedText themeColor="textSecondary" testID="feeder-today-empty">
          No meals today
        </ThemedText>
      ) : null}
      {meals.map((meal, index) => (
        // The place is part of the key: two meals can be the same.
        <View key={`${timeOf(meal)}-${index}`} style={styles.row} accessible>
          <ThemedText type="section">{timeOf(meal)}</ThemedText>
          <ThemedText style={styles.portions}>{portionsLabel(meal.portions)}</ThemedText>
          <ThemedText type="hint" testID={`feeder-today-${index}`}>
            {status(meal)}
          </ThemedText>
        </View>
      ))}
      {skipped.map(({ meal, index }) => (
        <View key={`skipped-${index}`} style={styles.row} accessible>
          <ThemedText type="section" themeColor="textTertiary">
            {timeOf(meal)}
          </ThemedText>
          <ThemedText type="hint" style={styles.portions}>
            Skipped today
          </ThemedText>
        </View>
      ))}
      <ThemedText type="footnote" testID="feeder-today-total">
        {`${portionsLabel(portionsOf(meals))} in the schedule, ${byHand} by hand`}
      </ThemedText>
      {hasUnknownDays(plan, feeder.order) ? (
        <ThemedText type="footnote" testID="feeder-some-days">
          Some meals run only on some days. Hive can’t tell yet which days this feeder means, so
          they are not in this list.
        </ThemedText>
      ) : null}
    </Group>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: Layout.minTouch,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.three,
  },
  portions: { flex: 1 },
});
