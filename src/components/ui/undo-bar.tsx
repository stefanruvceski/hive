import { useEffect, useEffectEvent } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { useScreenReader } from '@/hooks/use-screen-reader';
import { announce } from '@/lib/announce';

/** How long the bar stays before the change is final. */
export const undoMs = 6000;

type Props = {
  message: string;
  onUndo: () => void;
  onDismiss: () => void;
  /** Prefix of the test ids: `<idPrefix>-undo-bar`, `-undo-message`, `-undo`. */
  idPrefix: string;
};

/**
 * "Habit archived · Undo": a bar at the bottom that goes away by itself, except while a screen
 * reader is on (it takes longer than the timer to get to Undo). A new message starts the time
 * again; two changes in a row with the same words need a `key` to count as two.
 */
export function UndoBar({ message, onUndo, onDismiss, idPrefix }: Props) {
  const insets = useSafeAreaInsets();
  const screenReader = useScreenReader();
  // The timer must not start again just because the parent rendered with a new function.
  const dismiss = useEffectEvent(onDismiss);

  useEffect(() => announce(message), [message]);
  useEffect(() => {
    if (screenReader) return;
    const timer = setTimeout(() => dismiss(), undoMs);
    return () => clearTimeout(timer);
  }, [message, screenReader]);

  return (
    <View
      style={[styles.wrap, { bottom: insets.bottom + Spacing.three }]}
      pointerEvents="box-none"
      testID={`${idPrefix}-undo-bar`}>
      <GlassSurface kind="bar" radius={Layout.radius.row} style={styles.bar}>
        <ThemedText style={styles.message} role="alert" testID={`${idPrefix}-undo-message`}>
          {message}
        </ThemedText>
        <TextButton label="Undo" onPress={onUndo} testID={`${idPrefix}-undo`} />
        {screenReader ? (
          <TextButton label="Dismiss" onPress={onDismiss} testID={`${idPrefix}-undo-dismiss`} />
        ) : null}
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, paddingHorizontal: Spacing.three },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: Layout.listRow.paddingHorizontal,
  },
  message: { flex: 1, paddingVertical: Spacing.two },
});
