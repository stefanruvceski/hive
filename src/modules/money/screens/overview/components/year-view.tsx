import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMinor } from '@/utils/amount';

import { monthLabel } from '../../../domain/dates';
import { axisLabel, axisTicks, type MonthBar } from '../../../domain/overview';
import { Group } from '../../components/fields';

// Left gutter for the axis labels; the plot is the rest. Months are letters under the plot.
const chart = { width: 336, top: 8, plotHeight: 140, labelHeight: 18, gutter: 40, gap: 6 };
const monthLetters = 'JFMAMJJASOND'.split('');

type Props = {
  bars: MonthBar[];
  /** Opens a month of the year. */
  onMonth: (month: string) => void;
};

/** A year: income and spending side by side for each month, and the same as numbers. */
export function YearView({ bars, onMonth }: Props) {
  const total = bars.reduce(
    (acc, bar) => ({ income: acc.income + bar.income, expense: acc.expense + bar.expense }),
    { income: 0, expense: 0 },
  );
  const used = bars.filter((bar) => bar.income !== 0 || bar.expense !== 0);
  if (used.length === 0) {
    return (
      <ThemedText themeColor="textTertiary" testID="money-overview-empty">
        Nothing to show for this period yet.
      </ThemedText>
    );
  }
  const summary = `Income ${formatMinor(total.income)}, spent ${formatMinor(total.expense)}`;
  return (
    <>
      <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.card}>
        <View accessible aria-label={`Year chart. ${summary}`} testID="money-overview-chart">
          <Chart bars={bars} />
        </View>
        <View style={styles.legend} aria-hidden>
          <ThemedText type="footnote" themeColor="accentText">
            ● Income
          </ThemedText>
          <ThemedText type="footnote" themeColor="danger">
            ● Spent
          </ThemedText>
        </View>
      </GlassSurface>
      <ThemedText testID="money-overview-year-summary">{summary}</ThemedText>
      <Group title="Month by month">
        {used.map((bar) => (
          <MonthRow key={bar.month} bar={bar} onPress={() => onMonth(bar.month)} />
        ))}
      </Group>
    </>
  );
}

function Chart({ bars }: { bars: MonthBar[] }) {
  const theme = useTheme();
  const ticks = axisTicks(Math.max(0, ...bars.flatMap((bar) => [bar.income, bar.expense])));
  const top = ticks[ticks.length - 1] ?? 1;
  const slot = (chart.width - chart.gutter) / 12;
  const barWidth = (slot - chart.gap) / 2;
  // A month of refunds only is below zero: it has no bar, its number says so.
  const height = (value: number) => (Math.max(value, 0) / top) * chart.plotHeight;
  const total = chart.top + chart.plotHeight + chart.labelHeight;
  return (
    <Svg width="100%" height={total} viewBox={`0 0 ${chart.width} ${total}`}>
      {ticks.map((tick) => {
        const y = chart.top + chart.plotHeight - height(tick);
        return (
          <Fragment key={tick}>
            <Line
              x1={chart.gutter}
              x2={chart.width}
              y1={y}
              y2={y}
              stroke={theme.controlBorder}
              strokeWidth={1}
            />
            <SvgText
              x={chart.gutter - 6}
              y={y + 4}
              fontSize={10}
              textAnchor="end"
              fill={theme.textTertiary}>
              {axisLabel(tick)}
            </SvgText>
          </Fragment>
        );
      })}
      {bars.map((bar, index) => {
        const x = chart.gutter + index * slot + chart.gap / 2;
        const parts = [
          { name: 'income', value: bar.income, fill: theme.accentStrong },
          { name: 'expense', value: bar.expense, fill: theme.danger },
        ];
        return (
          <Fragment key={bar.month}>
            {parts.map((part, side) => (
              <Rect
                key={part.name}
                x={x + side * barWidth}
                y={chart.top + chart.plotHeight - height(part.value)}
                width={barWidth}
                height={height(part.value)}
                rx={2}
                fill={part.fill}
              />
            ))}
            <SvgText
              x={x + barWidth}
              y={chart.top + chart.plotHeight + 14}
              fontSize={11}
              textAnchor="middle"
              fill={theme.textTertiary}>
              {monthLetters[index]}
            </SvgText>
          </Fragment>
        );
      })}
    </Svg>
  );
}

function MonthRow({ bar, onPress }: { bar: MonthBar; onPress: () => void }) {
  const ripple = useRipple();
  const name = monthLabel(bar.month);
  return (
    <Pressable
      role="button"
      aria-label={`${name}, income ${formatMinor(bar.income)}, spent ${formatMinor(bar.expense)}`}
      onPress={onPress}
      android_ripple={ripple}
      testID={`money-overview-month-${bar.month}`}
      style={({ pressed }) => [styles.month, pressFade(pressed)]}>
      <ThemedText>{name}</ThemedText>
      <View style={styles.values}>
        <ThemedText type="footnote" themeColor="accentText">
          {`+${formatMinor(bar.income)}`}
        </ThemedText>
        <ThemedText type="footnote" themeColor="text">
          {`−${formatMinor(bar.expense)}`}
        </ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.three, gap: Spacing.one },
  legend: { flexDirection: 'row', gap: Spacing.three, paddingTop: Spacing.two },
  month: {
    minHeight: Layout.minTouchAndroid,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  values: { alignItems: 'flex-end' },
});
