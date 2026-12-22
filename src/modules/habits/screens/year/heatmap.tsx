import { type ComponentRef, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { buildYearGrid, heatLevel, weekColumn } from '../../domain/year';
import { withAlpha } from '../../habit-color';

/** Between "not done" and "done" there are only a few shades: more can't be told apart. */
const SHADES = 4;

/** A day's fill in one habit's color: full when done, fainter the less of the target it got. */
function habitFill(color: string, empty: string, value = 0): string {
  if (value <= 0) return empty;
  return value >= 1 ? color : withAlpha(color, 0.25 + 0.5 * (Math.ceil(value * SHADES) / SHADES));
}

const CELL = 14;
const GAP = 3;
const PITCH = CELL + GAP;
const RADIUS = 3;
const LABEL_HEIGHT = 20;

/** A rounded square of the grid as SVG path commands. */
function square(column: number, row: number): string {
  const side = CELL - 2 * RADIUS;
  const corner = `a${RADIUS} ${RADIUS} 0 0 1`;
  return (
    `M${column * PITCH + RADIUS} ${row * PITCH}h${side}${corner} ${RADIUS} ${RADIUS}` +
    `v${side}${corner} ${-RADIUS} ${RADIUS}h${-side}${corner} ${-RADIUS} ${-RADIUS}` +
    `v${-side}${corner} ${RADIUS} ${-RADIUS}z`
  );
}

/** A day's color: one habit's own, or a step by how much of what was asked was done. */
function dayFill(
  date: string,
  {
    color,
    steps,
    perDay,
    due,
    fractions,
  }: Pick<Props, 'color' | 'perDay' | 'due' | 'fractions'> & { steps: readonly string[] },
): string {
  const empty = steps[0] ?? 'transparent';
  const done = perDay.get(date) ?? 0;
  if (color) return habitFill(color, empty, fractions?.get(date) ?? done);
  return steps[heatLevel(done, due.get(date) ?? 0)] ?? empty;
}

type Weeks = readonly (readonly (string | null)[])[];

/** All the days of one color as a single path. */
function pathsByFill(weeks: Weeks, fillOf: (date: string) => string): Map<string, string> {
  const paths = new Map<string, string>();
  weeks.forEach((week, column) =>
    week.forEach((date, row) => {
      if (date === null) return;
      const fill = fillOf(date);
      paths.set(fill, (paths.get(fill) ?? '') + square(column, row));
    }),
  );
  return paths;
}

function squareOf(weeks: Weeks, date: string): string | null {
  const column = weeks.findIndex((week) => week.includes(date));
  return column < 0 ? null : square(column, weeks[column]?.indexOf(date) ?? 0);
}

type Props = {
  year: number;
  /** How many habits were done on each day, and how many were asked for. */
  perDay: ReadonlyMap<string, number>;
  due: ReadonlyMap<string, number>;
  summary: string;
  /** For one measurable habit: how far each logged day got to the target, 0–1. */
  fractions?: ReadonlyMap<string, number>;
  /** One habit's color: a done day is filled with it. Without it a day shades by how much of it was done. */
  color?: string;
  /** Today, when the year is the current one: the heatmap opens on its week, not on January. */
  focusDate?: string;
  /** The day whose details are shown; tapping one asks for it. */
  selected: string | null;
  onSelect: (date: string) => void;
};

/**
 * One square per day, Mon-first week columns. Drawn as one path per color, so a year is a handful
 * of native views, not 370. To a screen reader it is one picture with a summary: the days one by one
 * are in the month grid.
 */
export function YearHeatmap({
  year,
  perDay,
  due,
  summary,
  color,
  fractions,
  focusDate,
  selected,
  onSelect,
}: Props) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewportWidth = useRef(0);
  const theme = useTheme();
  const { weeks, months } = buildYearGrid(year);
  const steps = [theme.segmentTrack, theme.heat1, theme.heat2, theme.heat3, theme.heat4];
  const paths = pathsByFill(weeks, (date) =>
    dayFill(date, { color, steps, perDay, due, fractions }),
  );
  const selectedPath = selected ? squareOf(weeks, selected) : null;
  const width = weeks.length * PITCH;
  const height = 7 * PITCH;

  return (
    <View accessible role="img" aria-label={summary} testID="habits-year-heatmap">
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        aria-hidden
        onLayout={(event) => {
          viewportWidth.current = event.nativeEvent.layout.width;
        }}
        onContentSizeChange={() => {
          const column = focusDate ? weekColumn(year, focusDate) : null;
          if (column === null) return;
          const centered = column * PITCH + CELL / 2 - viewportWidth.current / 2;
          scroll.current?.scrollTo({ x: Math.max(0, centered), animated: false });
        }}>
        <View>
          <View style={styles.months}>
            {months.map(({ label, column }) => (
              <ThemedText
                key={label}
                type="footnote"
                themeColor="textTertiary"
                // The labels sit four squares apart: larger ones would run into each other.
                maxFontSizeMultiplier={1.4}
                style={[styles.month, { start: column * PITCH }]}>
                {label}
              </ThemedText>
            ))}
          </View>
          <Pressable
            onPress={({ nativeEvent }) => {
              const column = Math.floor(nativeEvent.locationX / PITCH);
              const date = weeks[column]?.[Math.floor(nativeEvent.locationY / PITCH)];
              if (date) onSelect(date);
            }}
            testID="habits-year-days">
            {/* The touch belongs to the box around it, so its place in the grid is known. */}
            <View pointerEvents="none">
              <Svg width={width} height={height}>
                {[...paths].map(([fill, d]) => (
                  <Path key={fill} d={d} fill={fill} />
                ))}
                {selectedPath && (
                  <Path d={selectedPath} fill="none" stroke={theme.text} strokeWidth={2} />
                )}
              </Svg>
            </View>
          </Pressable>
        </View>
      </ScrollView>
      <Legend
        steps={
          color
            ? [
                { fill: theme.segmentTrack, label: 'Not done' },
                ...(fractions
                  ? [{ fill: habitFill(color, theme.segmentTrack, 0.5), label: 'Partly' }]
                  : []),
                { fill: color, label: 'Done' },
              ]
            : steps.map((fill, index) => ({
                fill,
                label: index === 0 ? 'None' : index === steps.length - 1 ? 'All done' : undefined,
              }))
        }
      />
    </View>
  );
}

/** What the shades mean; part of the picture for a screen reader, whose summary says it in words. */
function Legend({ steps }: { steps: readonly { fill: string; label?: string }[] }) {
  return (
    <View style={styles.legend} testID="habits-year-legend">
      {steps.map(({ fill, label }, index) => (
        <View key={fill} style={styles.legendItem}>
          {/* "None ▢ ▢ ▢ ▢ All done": the last label comes after its square. */}
          {label && index === 0 && (
            <ThemedText type="footnote" themeColor="textSecondary">
              {label}
            </ThemedText>
          )}
          <View style={[styles.legendCell, { backgroundColor: fill }]} />
          {label && index > 0 && (
            <ThemedText type="footnote" themeColor="textSecondary">
              {label}
            </ThemedText>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  months: {
    height: LABEL_HEIGHT,
    marginBottom: Spacing.one,
  },
  month: {
    position: 'absolute',
    top: 0,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: Spacing.one,
    paddingTop: Spacing.two,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  legendCell: {
    width: CELL,
    height: CELL,
    borderRadius: RADIUS,
  },
});
