import { useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { SectionLabel } from '@/components/ui/section-label';
import { TextButton } from '@/components/ui/text-button';
import { Layout, MaxContentWidth } from '@/constants/theme';
import { useReduceMotion } from '@/hooks/use-reduce-motion';
import { useTheme } from '@/hooks/use-theme';

import { pageAt, todayLayout } from '../today-pages';
import { type TodayModule, TodayWidget } from './today-widget';

type Props = {
  modules: readonly TodayModule[];
  /** Ids of the apps behind the lock: their widgets show no numbers. */
  locked: readonly string[];
  onOpen: (module: TodayModule) => void;
  onOpenWeek: () => void;
};

/**
 * Home's Today section (Main.dc.html, #33): one square widget per module, swiped sideways and
 * snapping per card, with page dots that follow the strip and move it when tapped. At the largest
 * text sizes each widget is full width, one per page (LargeText.dc.html).
 */
export function TodaySection({ modules, locked, onOpen, onOpenWeek }: Props) {
  const theme = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const layout = todayLayout({ width, fontScale, count: modules.length });
  const [page, setPage] = useState(0);
  const current = Math.min(page, layout.positions - 1);
  const strip = useRef<ScrollViewInstance>(null);
  const reduceMotion = useReduceMotion();

  const goTo = (index: number) => {
    setPage(index);
    strip.current?.scrollTo({ x: layout.snapOffsets[index] ?? 0, animated: !reduceMotion });
  };

  return (
    <View
      aria-label="Today"
      style={[styles.section, { width: Math.min(width, MaxContentWidth) }]}
      testID="home-today">
      <View
        style={[styles.heading, { paddingHorizontal: layout.inset + Layout.today.headingInset }]}>
        <SectionLabel testID="home-today-title">Today</SectionLabel>
        <TextButton label="Your week" onPress={onOpenWeek} testID="home-week" />
      </View>
      <ScrollView
        ref={strip}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToOffsets={layout.snapOffsets}
        decelerationRate="fast"
        disableIntervalMomentum
        scrollEventThrottle={16}
        onScroll={(event) => {
          const next = pageAt(event.nativeEvent.contentOffset.x, layout);
          if (next !== current) setPage(next);
        }}
        // When the pages change (rotation, text size, a widget added or removed) the strip goes
        // back to the page the dots show, instead of resting between two.
        onContentSizeChange={() =>
          strip.current?.scrollTo({ x: layout.snapOffsets[current] ?? 0, animated: false })
        }
        contentContainerStyle={[
          styles.strip,
          {
            paddingStart: layout.inset,
            paddingEnd: Layout.gridGapAcross + Layout.today.endSpacer + layout.inset,
          },
        ]}
        testID="home-today-scroll">
        {modules.map((module) => (
          <TodayWidget
            key={module.id}
            module={module}
            width={layout.widgetWidth}
            locked={locked.includes(module.id)}
            onOpen={onOpen}
          />
        ))}
      </ScrollView>
      {layout.positions > 1 && (
        <View style={styles.dots} testID="home-today-dots">
          {Array.from({ length: layout.positions }, (_, index) => (
            <Pressable
              key={index}
              role="button"
              aria-label={`Today, page ${index + 1} of ${layout.positions}`}
              aria-selected={index === current}
              hitSlop={{ top: Layout.today.dot.slop, bottom: Layout.today.dot.slop }}
              onPress={() => goTo(index)}
              style={styles.dotTarget}
              testID={`home-today-dot-${index}`}>
              <View
                style={[
                  styles.dot,
                  index === current
                    ? { width: Layout.today.dot.activeWidth, backgroundColor: theme.accentStrong }
                    : { backgroundColor: theme.dotOff },
                ]}
              />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Layout.today.gap,
  },
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // Starts where the group grid starts; after the last widget also the design's spacer (gap + 8).
  strip: {
    columnGap: Layout.gridGapAcross,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Layout.today.dot.gap,
  },
  // 28 × 20 as drawn; hitSlop makes it 48 high (D5 in the #33 plan).
  dotTarget: {
    width: Layout.today.dot.target.width,
    height: Layout.today.dot.target.height,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: Layout.today.dot.size,
    height: Layout.today.dot.size,
    borderRadius: Layout.today.dot.size / 2,
  },
});
