import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui/icon';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { AppTints, Layout, Spacing } from '@/constants/theme';
import { useTheme, useThemeName } from '@/hooks/use-theme';

import { analyzeWeek, type DayResult } from '../../../../domain/analysis';
import { dayLong, dayShort, mondayOf } from '../../../../domain/days';
import type { HealthData } from '../../../../domain/health-data';
import { openDay } from '../../../links';

const words: Record<DayResult['status'], string> = {
  done: 'done',
  missed: 'missed',
  open: 'not done yet',
  upcoming: 'ahead',
  rest: 'rest',
};

/** The seven days of this week; each opens its day. */
export function WeekStrip({ data, today }: { data: HealthData; today: string }) {
  const theme = useTheme();
  const tint = AppTints.health[useThemeName()];
  const ripple = useRipple();
  return (
    <View style={styles.strip}>
      {analyzeWeek(data, mondayOf(today), today).days.map((day) => {
        const done = day.status === 'done';
        const border = day.date === today ? tint : done ? theme.accent : theme.controlBorder;
        return (
          <Pressable
            key={day.date}
            role="button"
            aria-label={`${dayLong(day.date)}, ${day.plan?.title ?? 'no plan'}, ${words[day.status]}`}
            onPress={() => openDay(day.date)}
            android_ripple={{ ...ripple, borderless: true }}
            testID={`health-day-${day.date}`}
            style={({ pressed }) => [styles.day, pressFade(pressed)]}>
            <ThemedText type="footnote" maxFontSizeMultiplier={1.3}>
              {dayShort(day.date).slice(0, 1)}
            </ThemedText>
            <View
              style={[
                styles.circle,
                { borderColor: border },
                done && { backgroundColor: theme.accent },
              ]}>
              {done ? (
                <Icon
                  name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                  size={Layout.listRow.icon.glyph}
                  tintColor={theme.onAccent}
                />
              ) : (
                <ThemedText
                  type="label"
                  themeColor={day.status === 'missed' ? 'textTertiary' : 'text'}
                  maxFontSizeMultiplier={1.2}
                  style={day.status === 'missed' && styles.missed}>
                  {Number(day.date.slice(8))}
                </ThemedText>
              )}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const { size, border } = Layout.health.day;
const styles = StyleSheet.create({
  strip: { flexDirection: 'row', justifyContent: 'space-between' },
  day: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.one,
    minHeight: Layout.minTouchAndroid,
    paddingVertical: Spacing.half,
  },
  circle: {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderWidth: border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missed: { textDecorationLine: 'line-through' },
});
