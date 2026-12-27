import { createElement, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { readerFor } from '@/components/hook-reader';
import { ThemedText } from '@/components/themed-text';
import { GlassCard } from '@/components/ui/glass-card';
import { Icon } from '@/components/ui/icon';
import { AppTints, type AppTint, Layout } from '@/constants/theme';
import { useTheme, useThemeEffects, useThemeName } from '@/hooks/use-theme';
import type { HiveModule } from '@/modules/registry';
import {
  type HomeSummary,
  type HomeSummaryResult,
  visibleUpNext,
  wholeFacts,
} from '@/utils/home-summary';

import { ProgressRing } from './progress-ring';

/** A module that has a Today widget. */
export type TodayModule = HiveModule & { useHomeSummary: () => HomeSummaryResult };

type Props = {
  module: TodayModule;
  width: number;
  /** Behind the app lock: says so instead of its numbers. */
  locked: boolean;
  onOpen: (module: TodayModule) => void;
};

/** What a screen reader says after the app's name. */
function spoken(result: HomeSummaryResult): string {
  if (result.status === 'pending') return 'loading';
  if (result.status === 'error') return 'summary unavailable';
  return result.summary.label;
}

/**
 * One square widget in Home's Today strip (docs/design/tokens.md, Today). Every app's widget has
 * the same two parts: a header row (the app's glyph and name in its tint, a small progress ring
 * with its count at the end) and a text block that rests on the bottom edge: a small caption, a
 * headline in words or a big figure with its unit, and one quiet line. Text is never cut: a widget
 * grows, and the ones beside it grow with it. The module's own summary hook gives the content; a
 * summary that is loading or failed shows inside the widget and never holds up the rest of Home; a
 * tap always opens the module. The summary of a locked app is not even read.
 */
export function TodayWidget({ module, width, locked, onOpen }: Props) {
  if (locked) return <WidgetCard module={module} width={width} result={null} onOpen={onOpen} />;
  return createElement(readerFor(module.useHomeSummary), {
    input: undefined,
    render: (result) => (
      <WidgetCard module={module} width={width} result={result} onOpen={onOpen} />
    ),
  });
}

type CardProps = Omit<Props, 'locked'> & {
  /** Null for a locked app. */
  result: HomeSummaryResult | null;
};

function WidgetCard({ module, width, result, onOpen }: CardProps) {
  const scheme = useThemeName();
  const summary = result?.status === 'success' ? result.summary : null;

  return (
    <Pressable
      role="button"
      aria-label={`${module.title}: ${result ? spoken(result) : 'locked'}`}
      aria-busy={result?.status === 'pending'}
      onPress={() => onOpen(module)}
      style={{ width }}
      testID={`home-today-${module.id}`}>
      {({ pressed }) => (
        <GlassCard style={styles.card} testID={`home-today-${module.id}-card`}>
          {/* Pressed fades the content, never the glass (iOS stops blurring under opacity). */}
          <View style={[styles.content, pressed && styles.pressed]}>
            <View style={styles.header}>
              <View style={styles.label}>
                <Icon
                  name={module.icon}
                  size={Layout.today.labelGlyph}
                  tintColor={AppTints[module.tint][scheme]}
                />
                <ThemedText type="label" tint={module.tint}>
                  {module.title}
                </ThemedText>
              </View>
              {summary?.kind === 'progress' && (
                <Count
                  share={summary.total > 0 ? summary.done / summary.total : 0}
                  text={`${summary.done}/${summary.total}`}
                  tint={module.tint}
                />
              )}
              {summary?.kind === 'message' && summary.ring && (
                <Count share={summary.ring.share} text={summary.ring.text} tint={module.tint} />
              )}
            </View>
            <View>
              {!result ? (
                <Locked />
              ) : summary ? (
                <SummaryBody id={`home-today-${module.id}`} summary={summary} tint={module.tint} />
              ) : result.status === 'error' ? (
                <ThemedText type="detail">{"Can't show today's summary"}</ThemedText>
              ) : (
                <Spinner testID={`home-today-${module.id}-loading`} />
              )}
            </View>
          </View>
        </GlassCard>
      )}
    </Pressable>
  );
}

/** The progress ring and the count beside it, at the end of the header row. */
function Count({ share, text, tint }: { share: number; text: string; tint: AppTint }) {
  return (
    <View style={styles.count}>
      <ProgressRing done={share} total={1} tint={tint} />
      <ThemedText type="unit" themeColor="textSecondary">
        {text}
      </ThemedText>
    </View>
  );
}

function Locked() {
  return (
    <View style={styles.label}>
      <LockGlyph />
      <ThemedText type="detail">Locked</ThemedText>
    </View>
  );
}

function LockGlyph() {
  const theme = useTheme();
  return (
    <Icon
      name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }}
      size={Layout.today.labelGlyph}
      tintColor={theme.textSecondary}
    />
  );
}

/** Shown only when reading takes a while: a summary that is there in 50 ms must not blink. */
const spinnerAfterMs = 150;

function Spinner({ testID }: { testID: string }) {
  const theme = useTheme();
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), spinnerAfterMs);
    return () => clearTimeout(timer);
  }, []);
  if (!late) return null;
  return <ActivityIndicator style={styles.spinner} color={theme.textSecondary} testID={testID} />;
}

type BodyProps = {
  /** The widget's testID: its parts are `<id>-figure` and `<id>-detail`. */
  id: string;
  summary: HomeSummary;
  tint: AppTint;
};

function SummaryBody({ id, summary, tint }: BodyProps) {
  if (summary.kind === 'message') {
    // A number or a time is drawn big; a unit sits small beside it, on its baseline.
    const figure = summary.figure === true || summary.footnote !== undefined;
    return (
      <>
        {summary.caption ? <ThemedText type="eyebrow">{summary.caption}</ThemedText> : null}
        {figure ? (
          <View style={[styles.figure, styles.headline]} testID={`${id}-figure`}>
            <ThemedText type="figure">{summary.headline}</ThemedText>
            {summary.footnote ? <ThemedText type="unit">{summary.footnote}</ThemedText> : null}
          </View>
        ) : (
          <ThemedText type="widgetTitle" style={styles.headline}>
            {summary.headline}
          </ThemedText>
        )}
        {summary.body ? (
          <ThemedText type="detail" style={styles.detail} testID={`${id}-detail`}>
            {wholeFacts(summary.body)}
          </ThemedText>
        ) : null}
      </>
    );
  }
  if (summary.upNext.length === 0) {
    return <ThemedText type="widgetTitle">All done today</ThemedText>;
  }
  const { shown, more } = visibleUpNext(summary.upNext);
  return (
    <>
      <ThemedText type="eyebrow">Up next</ThemedText>
      <View style={styles.list}>
        {shown.map((item) => (
          <View key={item.id} style={styles.item}>
            <Chip tint={tint}>{item.icon}</Chip>
            <ThemedText type="item" style={styles.itemName}>
              {item.name}
            </ThemedText>
          </View>
        ))}
        {more > 0 && (
          <ThemedText type="detail" themeColor="textTertiary">
            {`+${more} more`}
          </ThemedText>
        )}
      </View>
    </>
  );
}

/** An item's emoji on a small square in the app's tint, so a list of them lines up. */
function Chip({ tint, children }: { tint: AppTint; children: string }) {
  const scheme = useThemeName();
  const effects = useThemeEffects();
  return (
    <View style={[styles.chip, { backgroundColor: AppTints[tint][scheme] + effects.chipAlpha }]}>
      <ThemedText type="groupLabel" themeColor="text">
        {children}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  // Square at default text; taller when its text needs room (never clipped).
  // As tall as the tallest widget beside it.
  card: {
    flexGrow: 1,
    minHeight: Layout.card,
  },
  // The header row at the top, the text block on the bottom edge.
  content: {
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: Layout.today.widgetGap,
  },
  // App name at the start, the progress ring and count at the end.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Layout.today.inlineGap,
  },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.today.labelGap,
    flexShrink: 1,
  },
  count: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.today.inlineGap,
  },
  headline: {
    marginTop: Layout.today.messageGap,
  },
  // The unit wraps under the number when the two don't fit beside each other.
  figure: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: Layout.today.unitGap,
  },
  detail: {
    marginTop: Layout.today.detailGap,
  },
  list: {
    marginTop: Layout.today.listGap,
    gap: Layout.today.listGap,
  },
  item: {
    flexDirection: 'row',
    gap: Layout.today.itemGap,
  },
  // Wraps at large text sizes, never truncates.
  itemName: {
    flex: 1,
  },
  // Padded, not sized: it grows with the emoji at larger text sizes.
  chip: {
    minWidth: Layout.today.chip.size,
    minHeight: Layout.today.chip.size,
    padding: Layout.today.chip.padding,
    borderRadius: Layout.today.chip.radius,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  spinner: {
    alignSelf: 'flex-start',
  },
  pressed: {
    opacity: 0.6,
  },
});
