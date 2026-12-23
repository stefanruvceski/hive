import { StyleSheet, View } from 'react-native';

import { AppTints, Layout } from '@/constants/theme';
import { useTheme, useThemeName } from '@/hooks/use-theme';

export type Level = 'good' | 'ok' | 'warn' | 'low' | 'normal';

/** The color of a verdict; always beside words that say the same. */
export function useLevelColor() {
  const theme = useTheme();
  const scheme = useThemeName();
  const colors: Record<Level, string> = {
    good: theme.accentText,
    ok: theme.textTertiary,
    normal: theme.textTertiary,
    warn: AppTints.habits[scheme],
    low: AppTints.habits[scheme],
  };
  return (level: Level) => colors[level];
}

export function LevelDot({ level }: { level: Level }) {
  const color = useLevelColor()(level);
  return <View aria-hidden style={[styles.dot, { backgroundColor: color }]} />;
}

const { dot } = Layout.health;
const styles = StyleSheet.create({ dot: { width: dot, height: dot, borderRadius: dot / 2 } });
