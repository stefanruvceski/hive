import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';

import { Cover } from './cover';

type Props = {
  id: string;
  title: string;
  /** The lines under the title; empty ones are left out. */
  lines: readonly (string | null | undefined)[];
  cover: string | null;
  kind?: 'book' | 'picture';
  onPress?: () => void;
  /** At the end of the row: what can be done with it. */
  trailing?: ReactNode;
  testID: string;
};

/** One book: its cover, its title and a line or two about it. */
export function BookRow({ id, title, lines, cover, kind, onPress, trailing, testID }: Props) {
  const ripple = useRipple();
  const body = (
    <>
      <Cover uri={cover} id={id} kind={kind} />
      <View style={styles.text}>
        <ThemedText>{title}</ThemedText>
        {lines.filter(Boolean).map((line) => (
          <ThemedText key={line} type="footnote" themeColor="textSecondary">
            {line}
          </ThemedText>
        ))}
      </View>
    </>
  );
  return (
    // No blur: one per row of a scrolling list costs frames.
    <GlassSurface kind="glass" blur={false} radius={Layout.radius.row} style={styles.card}>
      {onPress ? (
        <Pressable
          role="button"
          onPress={onPress}
          android_ripple={ripple}
          testID={testID}
          style={({ pressed }) => [styles.row, styles.grow, pressFade(pressed)]}>
          {body}
        </Pressable>
      ) : (
        <View style={[styles.row, styles.grow]} testID={testID}>
          {body}
        </View>
      )}
      {trailing}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.two },
  grow: { flex: 1 },
  text: { flex: 1, gap: Spacing.half },
});
