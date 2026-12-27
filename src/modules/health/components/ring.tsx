import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { AppTints, type AppTint, Layout, Spacing } from '@/constants/theme';
import { useThemeEffects, useThemeName } from '@/hooks/use-theme';

const { size, stroke } = Layout.health.ring;

type Props = {
  /** 0…1; more than a full circle stays full. */
  share: number;
  /** Written in the middle. */
  value: string;
  title: string;
  /** Under the title, how much of how much: "6.412 / 8.000", "0 / 45 min". */
  amount: string;
  /** What a screen reader says after the title: "6.412 of 8.000 steps". */
  label: string;
  tint: AppTint;
  testID: string;
};

/** A daily ring: how much of today's amount is done, with the number in it, its name and its goal under it. */
export function Ring({ share, value, title, amount, label, tint, testID }: Props) {
  const scheme = useThemeName();
  const { ringTrackAlpha } = useThemeEffects();
  const color = AppTints[tint][scheme];
  const radius = (size - stroke) / 2;
  const around = 2 * Math.PI * radius;
  const done = Math.min(1, Math.max(0, share));
  const circle = { cx: size / 2, cy: size / 2, r: radius, fill: 'none', strokeWidth: stroke };

  return (
    <View
      style={styles.ring}
      role="img"
      accessible
      aria-label={`${title}, ${label}`}
      testID={testID}>
      <View style={styles.dial}>
        <Svg width={size} height={size} style={styles.turned}>
          <Circle {...circle} stroke={color + ringTrackAlpha} />
          {done > 0 ? (
            <Circle
              {...circle}
              stroke={color}
              strokeLinecap="round"
              strokeDasharray={[around * done, around]}
            />
          ) : null}
        </Svg>
        <View style={styles.middle}>
          <ThemedText
            type="segmentSelected"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={styles.value}>
            {value}
          </ThemedText>
        </View>
      </View>
      <ThemedText type="tileLabel" style={styles.title}>
        {title}
      </ThemedText>
      <ThemedText type="footnote" style={styles.title} testID={`${testID}-amount`}>
        {amount}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  // `flexShrink`: a long amount goes on two lines, and three rings stay in one row.
  ring: { alignItems: 'center', gap: Spacing.half, flexBasis: size, flexGrow: 1, flexShrink: 1 },
  dial: { width: size, height: size },
  // The circle starts at the top.
  turned: { transform: [{ rotate: '-90deg' }] },
  middle: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: stroke + Spacing.half,
  },
  value: { fontVariant: ['tabular-nums'] },
  title: { textAlign: 'center' },
});
