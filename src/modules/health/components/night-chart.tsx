import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Layout, SleepColors, Spacing } from '@/constants/theme';
import { useTheme, useThemeName } from '@/hooks/use-theme';

import { formatSpan } from '../domain/numbers';
import { nightClock, type NightStats, stagesOf } from '../domain/sleep';

const lanes = ['awake', 'rem', 'light', 'deep'] as const;
type Lane = (typeof lanes)[number];
const names: Record<Lane, string> = { awake: 'Awake', rem: 'REM', light: 'Light', deep: 'Deep' };
const { lane, gap } = Layout.health.night;
const HEIGHT = lanes.length * lane + (lanes.length - 1) * gap;

/** The night from left to right, each stage in its own lane, with how long each took. */
export function NightChart({ stats, testID }: { stats: NightStats; testID: string }) {
  const theme = useTheme();
  const colors = SleepColors[useThemeName()];
  const [width, setWidth] = useState(0);
  const { night } = stats;
  const xOf = (time: number) => ((time - night.start) / (night.end - night.start)) * width;
  const topOf = (kind: Lane) => lanes.indexOf(kind) * (lane + gap);
  const label = lanes.map((kind) => `${names[kind]} ${formatSpan(stats[kind])}`).join(', ');

  return (
    <View style={styles.night} role="img" accessible aria-label={label} testID={testID}>
      {stats.staged ? (
        <View style={styles.plot} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          {width > 0 ? (
            <Svg width={width} height={HEIGHT}>
              {lanes.map((kind) => (
                <Line
                  key={kind}
                  x1={0}
                  x2={width}
                  y1={topOf(kind) + lane / 2}
                  y2={topOf(kind) + lane / 2}
                  stroke={theme.separator}
                  strokeWidth={1}
                />
              ))}
              {stagesOf(night).map((stage) => {
                const kind: Lane = stage.kind === 'asleep' ? 'light' : stage.kind;
                return (
                  <Rect
                    key={stage.start}
                    x={xOf(stage.start)}
                    y={topOf(kind)}
                    width={Math.max(2, xOf(stage.end) - xOf(stage.start) - 1)}
                    height={lane}
                    rx={3}
                    fill={colors[kind]}
                  />
                );
              })}
            </Svg>
          ) : null}
        </View>
      ) : null}
      <View style={styles.axis}>
        <ThemedText type="footnote">{nightClock(night.start, night)}</ThemedText>
        <ThemedText type="footnote">{nightClock(night.end, night)}</ThemedText>
      </View>
      {stats.staged ? (
        <View style={styles.legend}>
          {lanes.map((kind) => (
            <View key={kind} style={styles.entry}>
              <View style={[styles.dot, { backgroundColor: colors[kind] }]} />
              <ThemedText type="footnote">
                {names[kind]} {formatSpan(stats[kind])}
              </ThemedText>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  night: { gap: Spacing.two },
  plot: { height: HEIGHT },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three, rowGap: Spacing.one },
  entry: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  dot: {
    width: Layout.health.dot,
    height: Layout.health.dot,
    borderRadius: Layout.health.dot / 2,
  },
});
