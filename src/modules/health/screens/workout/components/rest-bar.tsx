import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { TextButton } from '@/components/ui/text-button';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { useCountdown } from '../../../components/use-countdown';
import { formatDuration } from '../../../domain/numbers';

type Props = {
  until: number;
  /** The whole rest, for the bar. */
  seconds: number;
  onMore: () => void;
  onSkip: () => void;
  onEnd: () => void;
};

/** The rest between two sets, over the bottom of the workout. */
export function RestBar({ until, seconds, onMore, onSkip, onEnd }: Props) {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  const left = useCountdown(until, onEnd) ?? 0;
  const share = Math.min(1, left / Math.max(1, seconds));
  return (
    <View style={[styles.place, { bottom: bottom + Spacing.two }]} pointerEvents="box-none">
      <GlassSurface
        kind="bar"
        radius={Layout.radius.row}
        style={[styles.bar, { backgroundColor: theme.background }]}
        testID="health-rest">
        <View style={styles.row}>
          <View
            style={styles.text}
            accessible
            aria-label={`Rest, ${left} seconds left`}
            role="timer">
            <ThemedText type="footnote">Rest</ThemedText>
            <ThemedText type="number" style={styles.time} testID="health-rest-left">
              {formatDuration(left)}
            </ThemedText>
          </View>
          <TextButton label="+30 s" onPress={onMore} testID="health-rest-more" />
          <TextButton label="Skip" onPress={onSkip} testID="health-rest-skip" />
        </View>
        <View aria-hidden style={[styles.track, { backgroundColor: theme.segmentTrack }]}>
          <View
            style={[styles.fill, { backgroundColor: theme.accent, width: `${share * 100}%` }]}
          />
        </View>
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: Layout.screenMargin, right: Layout.screenMargin },
  bar: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  text: { flex: 1 },
  time: { fontVariant: ['tabular-nums'] },
  track: { height: Layout.health.bar },
  fill: { height: '100%' },
});
