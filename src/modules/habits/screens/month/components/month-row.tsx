import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui/icon';
import { pressFade } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';
import { useTheme } from '@/hooks/use-theme';
import { tapHaptic } from '@/lib/haptics';

import { amountProgress, formatAmount, shortAmount } from '../../../domain/goal';
import type { MonthDay } from '../../../domain/month';
import { withAlpha } from '../../../habit-color';

// Narrower than the 48 pt row so more days fit at once; the row stays 48 pt high.
export const CELL_WIDTH = 40;
const MARK = 30;

type Props = {
  habitId: string;
  name: string;
  color: string;
  quit: boolean;
  /** The target of a habit that asks for an amount; null for one that is just ticked. */
  target: number | null;
  unit: string | null;
  days: readonly MonthDay[];
  /** One letter per day (`monthMarks`), and the amounts joined by `|` (`monthAmounts`). */
  marks: string;
  amounts: string;
  today: string;
  height: number;
  onToggle: (habitId: string, date: string, done: boolean) => void;
  onOpenAmount: (habitId: string, date: string) => void;
};

/**
 * A habit's month. Everything it is given is plain text or a number, so a tap redraws only the row
 * it is in, and in that row only the cell.
 */
export function MonthRow({
  habitId,
  name,
  color,
  quit,
  target,
  unit,
  days,
  marks,
  amounts,
  today,
  height,
  onToggle,
  onOpenAmount,
}: Props) {
  const given = amounts === '' ? [] : amounts.split('|');
  return (
    <View style={styles.row}>
      {days.map(({ date }, index) => (
        <MonthCell
          key={date}
          habitId={habitId}
          name={name}
          color={color}
          quit={quit}
          target={target}
          unit={unit}
          date={date}
          mark={marks[index] ?? 'f'}
          amount={given[index] ?? ''}
          isToday={date === today}
          height={height}
          onToggle={onToggle}
          onOpenAmount={onOpenAmount}
        />
      ))}
    </View>
  );
}

type CellProps = Omit<Props, 'days' | 'marks' | 'amounts' | 'today'> & {
  date: string;
  mark: string;
  amount: string;
  isToday: boolean;
};

function MonthCell({
  habitId,
  name,
  color,
  quit,
  target,
  unit,
  date,
  mark,
  amount,
  isToday,
  height,
  onToggle,
  onOpenAmount,
}: CellProps) {
  const theme = useTheme();
  const formatDate = useFormatDate();
  const testID = `habits-month-cell-${habitId}-${date}`;

  if (mark === 'f') {
    // Nothing to touch, so just the outline: most of a new month is made of these.
    return (
      <View aria-disabled testID={testID} style={[styles.cell, { height }]}>
        <View style={[styles.mark, { borderColor: color }, styles.faint]} />
      </View>
    );
  }

  const done = mark === 'd';
  const skipped = mark === 's';
  // A measurable day short of its target shows the amount and how far it got.
  const value = target === null || amount === '' ? null : Number(amount);
  const partial = !done && value !== null;
  const label = [
    name,
    formatDate(date),
    ...(value === null ? [] : [formatAmount(value, unit)]),
    ...(skipped ? ['skipped'] : []),
  ].join(', ');
  return (
    <Pressable
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      onPress={() => {
        tapHaptic();
        if (target === null) onToggle(habitId, date, !done);
        else onOpenAmount(habitId, date);
      }}
      testID={testID}
      style={({ pressed }) => [
        styles.cell,
        { height },
        isToday && { backgroundColor: theme.accentFill },
        pressFade(pressed),
      ]}>
      <View
        style={[
          styles.mark,
          { borderColor: color },
          done && { backgroundColor: color },
          mark === 'x' && styles.faint,
        ]}>
        {partial && !quit && (
          <View
            style={[
              styles.fill,
              {
                backgroundColor: withAlpha(color, 0.4),
                height: `${amountProgress(value, target ?? 0) * 100}%`,
              },
            ]}
          />
        )}
        {partial && (
          <ThemedText
            type="footnote"
            themeColor={quit ? 'danger' : 'text'}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.3}>
            {shortAmount(value)}
          </ThemedText>
        )}
        {skipped && !partial && (
          <ThemedText type="footnote" themeColor="textSecondary" maxFontSizeMultiplier={1.3}>
            –
          </ThemedText>
        )}
        {done && (
          <Icon
            name={{ ios: 'checkmark', android: 'check', web: 'check' }}
            size={Layout.control.glyph}
            tintColor={theme.background}
          />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  cell: {
    width: CELL_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: {
    width: MARK,
    height: MARK,
    borderRadius: Spacing.two,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
  },
  faint: { opacity: 0.35 },
});
