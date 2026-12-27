import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

import { type DayOrder, daysLabel } from '../domain/day-order';
import { isOn, mealHex, minutesOf, type RawMeal } from '../domain/meal-plan';
import { mostInADay, portionsLabel, timeOf } from '../domain/meals';

/** The schedule as it will be, before anything is sent. */
export function PlanPreview({
  plan,
  order,
  testID,
}: {
  plan: readonly RawMeal[];
  order: DayOrder | null;
  testID: string;
}) {
  const meals = [...plan].sort((a, b) => minutesOf(a) - minutesOf(b));
  return (
    <View style={styles.list} testID={testID}>
      {meals.map((meal, index) => (
        <ThemedText
          key={`${mealHex(meal)}-${index}`}
          themeColor={isOn(meal) ? 'text' : 'textTertiary'}>
          {[
            timeOf(meal),
            portionsLabel(meal.portions),
            daysLabel(meal, order),
            ...(isOn(meal) ? [] : ['off']),
          ].join(' · ')}
        </ThemedText>
      ))}
      <ThemedText type="footnote">{`Up to ${portionsLabel(mostInADay(plan))} a day`}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: Spacing.one } });
