import type { ReactNode } from 'react';
import { KeyboardAvoidingView, StyleSheet } from 'react-native';

/**
 * Keeps a focused input above the keyboard on both platforms. Android draws edge-to-edge, so the
 * window no longer resizes for the keyboard: the screen pads itself on Android too.
 */
export function KeyboardAvoider({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={styles.fill}>
      {children}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
