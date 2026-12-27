import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { SwipeRow } from '@/components/ui/swipe-row';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Layout, Spacing } from '@/constants/theme';
import type { SwipeSide } from '@/utils/swipe';

import { type DayOrder, daysLabel } from '../../../domain/day-order';
import { isOn } from '../../../domain/meal-plan';
import { portionsLabel, timeOf } from '../../../domain/meals';
import { overrideLabel, type ShownMeal } from '../../../domain/overrides';

type Props = {
  row: ShownMeal;
  id: string;
  order: DayOrder | null;
  dayName: (date: string) => string;
  open: SwipeSide | null;
  onOpenChange: (side: SwipeSide | null) => void;
  disabled: boolean;
  onPress: () => void;
  onDelete: () => void;
  onToggle: (on: boolean) => void;
};

/** A meal: a tap edits it, a swipe deletes it, and the switch turns it on or off. */
export function MealRow({
  row,
  id,
  order,
  dayName,
  open,
  onOpenChange,
  disabled,
  onPress,
  onDelete,
  onToggle,
}: Props) {
  const ripple = useRipple();
  const { meal, changes, temporary } = row;
  const on = isOn(meal);
  const name = `${timeOf(meal)}, ${portionsLabel(meal.portions)}`;
  const days = temporary ? `Only ${dayName(temporary.date)}` : daysLabel(meal, order);
  return (
    <SwipeRow
      open={open}
      onOpenChange={onOpenChange}
      onEdit={onPress}
      onArchive={onDelete}
      archiveLabel="Delete"
      enabled={!disabled}
      name={name}
      testID={`feeder-swipe-${id}`}>
      {(actions) => (
        <GlassSurface kind="glass" blur={false} radius={Layout.radius.row} style={styles.row}>
          <Pressable
            role="button"
            aria-label={[name, days, on ? 'on' : 'off'].join(', ')}
            onPress={onPress}
            disabled={disabled}
            android_ripple={ripple}
            testID={`feeder-meal-${id}`}
            style={({ pressed }) => [styles.text, pressFade(pressed)]}
            {...actions}>
            <ThemedText type="headline" themeColor={on ? 'text' : 'textTertiary'}>
              {timeOf(meal)}
            </ThemedText>
            <ThemedText type="hint">{`${portionsLabel(meal.portions)} · ${days}`}</ThemedText>
            {changes.map((change) => (
              <ThemedText key={change.id} type="hint" themeColor="accentText">
                {overrideLabel(change, dayName(change.date))}
              </ThemedText>
            ))}
          </Pressable>
          {temporary ? null : (
            <View style={styles.switch}>
              <ToggleSwitch
                value={on}
                onValueChange={(next) => {
                  if (!disabled) onToggle(next);
                }}
                label={`${timeOf(meal)} meal`}
                testID={`feeder-toggle-${id}`}
              />
            </View>
          )}
        </GlassSurface>
      )}
    </SwipeRow>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingEnd: Spacing.three },
  text: {
    flex: 1,
    minHeight: Layout.minTouchAndroid,
    justifyContent: 'center',
    padding: Spacing.three,
    gap: Spacing.half,
  },
  switch: { alignItems: 'center', justifyContent: 'center' },
});
