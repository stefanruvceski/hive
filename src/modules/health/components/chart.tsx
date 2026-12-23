import { useState } from 'react';
import { type GestureResponderEvent, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { AppTints, type AppTint, Layout, Spacing } from '@/constants/theme';
import { useTheme, useThemeName } from '@/hooks/use-theme';

import { barPath, type ChartPoint, heightOf, linePath, scaleOf } from '../domain/chart';

export type ChartEntry = {
  /** The day or week. */
  key: string;
  /** Shown when the point is touched: "Week of 5 Oct". */
  label: string;
  value: number | null;
};

type Props = {
  kind: 'line' | 'bar';
  entries: readonly ChartEntry[];
  format: (value: number) => string;
  tint: AppTint;
  /** A dashed line with this name at this value. */
  goal?: { value: number; label: string } | null;
  /** Smaller is better, and drawn higher: a pace. */
  flip?: boolean;
  /** What a screen reader says: "Resting heart rate, last 12 weeks". */
  label: string;
  /** First and last thing on the axis. */
  from: string;
  to: string;
  testID: string;
};

const { height, line, dot, barGap, barRadius, label: labelSize } = Layout.health.chart;
/** Past this the numbers would take the room of the chart. */
const MAX_SCALE = 1.6;
const PAD = Spacing.two;

/**
 * One series over time. Touch or drag across it to read each value; without a touch the caption
 * says the last one, so the chart is never without a number.
 */
export function Chart({
  kind,
  entries,
  format,
  tint,
  goal = null,
  flip = false,
  label,
  from,
  to,
  testID,
}: Props) {
  const theme = useTheme();
  const color = AppTints[tint][useThemeName()];
  const [width, setWidth] = useState(0);
  const [touched, setTouched] = useState<number | null>(null);
  const textScale = Math.min(Math.max(useWindowDimensions().fontScale, 1), MAX_SCALE);

  const known = entries.flatMap((entry, index) =>
    entry.value === null ? [] : [{ ...entry, value: entry.value, index }],
  );
  const last = known.at(-1);
  if (!last) {
    return (
      <ThemedText type="hint" testID={`${testID}-empty`}>
        Nothing here yet.
      </ThemedText>
    );
  }
  const scale = scaleOf(
    [...known.map((entry) => entry.value), ...(goal ? [goal.value] : [])],
    kind === 'bar',
  );
  const slot = width / entries.length;
  const xOf = (index: number) =>
    kind === 'bar'
      ? slot * (index + 0.5)
      : entries.length === 1
        ? width / 2
        : PAD + ((width - 2 * PAD) * index) / (entries.length - 1);
  const yOf = (value: number) => PAD + heightOf(value, scale, height - 2 * PAD, flip);
  const points: (ChartPoint & { index: number })[] = known.map((entry) => ({
    x: xOf(entry.index),
    y: yOf(entry.value),
    index: entry.index,
  }));
  const shown = known.find((entry) => entry.index === touched) ?? last;
  const marked = points.find((point) => point.index === shown.index);

  const follow = (event: GestureResponderEvent) => {
    const x = event.nativeEvent.locationX;
    const nearest = points.reduce((best, point) =>
      Math.abs(point.x - x) < Math.abs(best.x - x) ? point : best,
    );
    setTouched(nearest.index);
  };
  const barWidth = Math.max(2, Math.min(slot - barGap, 24));

  return (
    <View style={styles.chart} testID={testID}>
      <View style={styles.caption}>
        <ThemedText type="headline" testID={`${testID}-shown`}>
          {format(shown.value)}
        </ThemedText>
        <ThemedText type="hint">{shown.label}</ThemedText>
      </View>
      <View
        role="img"
        accessible
        aria-label={`${label}. ${known.map((entry) => `${entry.label}: ${format(entry.value)}`).join('. ')}`}
        style={styles.plot}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={follow}
        onResponderMove={follow}
        onResponderRelease={() => setTouched(null)}
        onResponderTerminate={() => setTouched(null)}>
        {width > 0 ? (
          <Svg width={width} height={height} pointerEvents="none">
            <Line
              x1={0}
              x2={width}
              y1={height - PAD}
              y2={height - PAD}
              stroke={theme.separator}
              strokeWidth={1}
            />
            {goal ? (
              <>
                <Line
                  x1={0}
                  x2={width}
                  y1={yOf(goal.value)}
                  y2={yOf(goal.value)}
                  stroke={theme.textQuaternary}
                  strokeWidth={1}
                  strokeDasharray={[4, 4]}
                />
                <SvgText
                  x={0}
                  y={yOf(goal.value) - Spacing.one}
                  fill={theme.textTertiary}
                  fontSize={labelSize * textScale}
                  textAnchor="start">
                  {goal.label}
                </SvgText>
              </>
            ) : null}
            {kind === 'bar'
              ? points.map((point) => (
                  <Path
                    key={point.index}
                    d={barPath(point.x - barWidth / 2, point.y, barWidth, height - PAD, barRadius)}
                    fill={color}
                    opacity={touched === null || point.index === touched ? 1 : 0.45}
                  />
                ))
              : null}
            {kind === 'line' ? (
              <>
                <Path d={linePath(points)} fill="none" stroke={color} strokeWidth={line} />
                {marked ? (
                  <>
                    {touched === null ? null : (
                      <Line
                        x1={marked.x}
                        x2={marked.x}
                        y1={PAD}
                        y2={height - PAD}
                        stroke={theme.divider}
                        strokeWidth={1}
                      />
                    )}
                    <Circle
                      cx={marked.x}
                      cy={marked.y}
                      r={dot + 1}
                      fill={color}
                      stroke={theme.background}
                      strokeWidth={2}
                    />
                  </>
                ) : null}
              </>
            ) : null}
          </Svg>
        ) : null}
      </View>
      <View style={styles.axis}>
        <ThemedText type="footnote">{from}</ThemedText>
        <ThemedText type="footnote">{to}</ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: Spacing.two },
  caption: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: Spacing.two },
  plot: { height },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
});
