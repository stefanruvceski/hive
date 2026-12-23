import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';

type Props = {
  title?: string;
  /** Beside the title: a number, a word. */
  value?: string;
  /** Under the title, for what the card is about. */
  about?: string;
  /** The whole card opens something. */
  onPress?: () => void;
  children?: ReactNode;
  testID: string;
};

/** A block of a Health screen: a title, an optional value beside it, and its content. */
export function Card({ title, value, about, onPress, children, testID }: Props) {
  const ripple = useRipple();
  const content = (
    <>
      {title ? (
        <View style={styles.heading}>
          <ThemedText type="section" role="heading" style={styles.title}>
            {title}
          </ThemedText>
          {value ? (
            <ThemedText type="hint" testID={`${testID}-value`}>
              {value}
            </ThemedText>
          ) : null}
        </View>
      ) : null}
      {about ? <ThemedText type="hint">{about}</ThemedText> : null}
      {children}
    </>
  );
  return (
    <GlassSurface kind="glass" radius={Layout.radius.list} testID={testID}>
      {onPress ? (
        <Pressable
          role="button"
          onPress={onPress}
          android_ripple={ripple}
          testID={`${testID}-open`}
          style={({ pressed }) => [styles.content, styles.round, pressFade(pressed)]}>
          {content}
        </Pressable>
      ) : (
        <View style={styles.content}>{content}</View>
      )}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Layout.listRow.gap },
  // Keeps the ripple inside the corners.
  round: { borderRadius: Layout.radius.list, overflow: 'hidden' },
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: Layout.listRow.gap,
  },
  title: { flexGrow: 1 },
});
