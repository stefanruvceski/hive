import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { pressFade } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';
import { useTheme } from '@/hooks/use-theme';

import { dayName } from '../../../domain/day-list';
import { isoWeekday, lastDays, weekdayLabels } from '../../../domain/schedule';

/** How many days back can be logged from the list; older ones are in History. */
export const stripDays = 7;

type Props = {
  today: string;
  /** The day the list shows. */
  value: string;
  onChange: (date: string) => void;
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The last seven days: tap one to log what was done then. */
export function DayStrip({ today, value, onChange }: Props) {
  const theme = useTheme();
  const formatDate = useFormatDate();
  return (
    // Not `accessible`: that would merge the days into one element on iOS.
    <View style={styles.strip} role="radiogroup" aria-label="Day" testID="habits-days">
      {lastDays(today, stripDays).map((date) => {
        const selected = date === value;
        return (
          <Pressable
            key={date}
            role="radio"
            aria-checked={selected}
            aria-label={`${capital(dayName(date, today))}, ${formatDate(date)}`}
            onPress={() => onChange(date)}
            testID={`habits-day-${date}`}
            style={({ pressed }) => [
              styles.day,
              { borderColor: selected ? theme.accentStrong : theme.controlBorder },
              selected && { backgroundColor: theme.segmentSelected },
              pressFade(pressed),
            ]}>
            <ThemedText
              type="footnote"
              themeColor={selected ? 'text' : 'textSecondary'}
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.6}>
              {weekdayLabels[isoWeekday(date) - 1]}
            </ThemedText>
            <ThemedText
              type="action"
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.6}>
              {Number(date.slice(8))}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    gap: Spacing.one,
  },
  day: {
    flex: 1,
    minHeight: Layout.minTouchAndroid,
    paddingVertical: Spacing.one,
    borderRadius: Layout.listRow.icon.radius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
