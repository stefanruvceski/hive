import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

type Props = {
  /** 0–1; anything outside is drawn as an empty or a full bar. */
  share: number;
  tone?: 'accent' | 'danger';
  /** Names the bar for screen readers; without it the text beside it says the same. */
  label?: string;
};

/** A thin bar filled to a share: spending of a category, or how much of a budget is used. */
export function ShareBar({ share, tone = 'accent', label }: Props) {
  const theme = useTheme();
  const percent = Math.round(Math.min(Math.max(share, 0), 1) * 100);
  return (
    <View
      {...(label
        ? { accessible: true, role: 'progressbar', 'aria-label': label, 'aria-valuenow': percent }
        : { 'aria-hidden': true })}
      style={[styles.track, { backgroundColor: theme.controlBorder }]}>
      <View
        style={[
          styles.fill,
          {
            width: `${percent}%`,
            backgroundColor: tone === 'danger' ? theme.danger : theme.accentStrong,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
});
