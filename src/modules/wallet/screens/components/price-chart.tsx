import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { G, Line, Path, Text as SvgText } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { HabitColors, Spacing } from '@/constants/theme';
import { useTheme, useThemeName } from '@/hooks/use-theme';

import { curvePath } from '../../domain/curve';
import type { PricePoint } from '../../domain/price-book';
import { chartSeries } from '../../domain/price-chart';
import { formatAmount } from '../../domain/receipt-stats';

const HEIGHT = 140;
const PAD = 8;
/** Room on the left for the price labels. */
const GUTTER = 52;
const LABEL_SIZE = 11;
/** Past this the labels would take the room of the line itself. */
const MAX_LABEL_SCALE = 1.6;
const MARK = 4;

/** Each shop has its own mark as well as its color, for who cannot tell the colors apart. */
const marks: readonly ((x: number, y: number) => string)[] = [
  (x, y) =>
    `M${x - MARK} ${y}a${MARK} ${MARK} 0 1 0 ${2 * MARK} 0a${MARK} ${MARK} 0 1 0 ${-2 * MARK} 0z`,
  (x, y) => `M${x - MARK} ${y - MARK}h${2 * MARK}v${2 * MARK}h${-2 * MARK}z`,
  (x, y) => `M${x} ${y - MARK}L${x + MARK} ${y + MARK}H${x - MARK}z`,
  (x, y) => `M${x} ${y - MARK - 1}L${x + MARK + 1} ${y}L${x} ${y + MARK + 1}L${x - MARK - 1} ${y}z`,
];
const markOf = (i: number, x: number, y: number) => marks[i % marks.length]?.(x, y) ?? '';

/** Price over time: one line per shop (a legend names them), highest price at the top. */
export function PriceChart({
  history,
  testID,
}: {
  history: readonly PricePoint[];
  testID: string;
}) {
  const [width, setWidth] = useState(0);
  const mode = useThemeName();
  const theme = useTheme();
  // The numbers follow the phone's text size, and so does the room for them.
  const scale = Math.min(Math.max(useWindowDimensions().fontScale, 1), MAX_LABEL_SCALE);
  const gutter = GUTTER * scale;
  const labelSize = LABEL_SIZE * scale;
  const plotWidth = Math.max(width - gutter - PAD, 0);
  const { series, min, max } = chartSeries(history, plotWidth, HEIGHT - PAD * 2);
  const ticks = min === max ? [max] : [max, Math.round((max + min) / 2), min];
  const tickY = (price: number) =>
    PAD +
    (max === min ? (HEIGHT - PAD * 2) / 2 : ((max - price) / (max - min)) * (HEIGHT - PAD * 2));
  const color = (i: number) => {
    const c = HabitColors[(i * 3) % HabitColors.length] ?? HabitColors[0];
    return c[mode === 'dark' ? 'dark' : 'light'];
  };
  const first = history.reduce((a, p) => (p.date < a ? p.date : a), history[0]?.date ?? '');
  const last = history.reduce((a, p) => (p.date > a ? p.date : a), first);
  return (
    <View
      style={styles.box}
      testID={testID}
      accessible
      accessibilityLabel={`Price chart, ${series.length} shops, from ${formatAmount(min)} to ${formatAmount(max)}`}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.plot}>
        {width > 0 ? (
          <Svg width={width} height={HEIGHT}>
            {ticks.map((price) => (
              <G key={price}>
                <Line
                  x1={gutter}
                  x2={width}
                  y1={tickY(price)}
                  y2={tickY(price)}
                  stroke={theme.separator}
                  strokeWidth={1}
                />
                <SvgText
                  x={gutter - PAD}
                  y={tickY(price) + labelSize / 3}
                  fill={theme.textTertiary}
                  fontSize={labelSize}
                  textAnchor="end">
                  {formatAmount(price)}
                </SvgText>
              </G>
            ))}
            {series.map((s, i) => {
              const line = curvePath(s.points.map((p) => ({ x: p.x + gutter, y: p.y + PAD })));
              return (
                <G key={s.shopKey}>
                  {s.points.length > 1 ? (
                    <Path d={line} fill="none" stroke={color(i)} strokeWidth={2} />
                  ) : null}
                  <Path
                    d={s.points.map((p) => markOf(i, p.x + gutter, p.y + PAD)).join('')}
                    fill={color(i)}
                  />
                </G>
              );
            })}
          </Svg>
        ) : null}
      </View>
      <View style={[styles.axis, { paddingLeft: gutter }]}>
        <ThemedText type="footnote">{first}</ThemedText>
        <ThemedText type="footnote">{last}</ThemedText>
      </View>
      <View style={styles.legend}>
        {series.map((s, i) => (
          <View key={s.shopKey} style={styles.legendItem}>
            <Svg width={3 * MARK} height={3 * MARK}>
              <Path d={markOf(i, 1.5 * MARK, 1.5 * MARK)} fill={color(i)} />
            </Svg>
            <ThemedText type="footnote">{s.shop}</ThemedText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: Spacing.one },
  plot: { height: HEIGHT },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
});
