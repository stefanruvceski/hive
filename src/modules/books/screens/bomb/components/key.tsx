import type { ReactNode } from 'react';
import { Pressable, type PressableProps, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BombColors, Layout, Spacing } from '@/constants/theme';

type Props = Pick<PressableProps, 'role' | 'aria-checked'> & {
  /** What a screen reader says: in Serbian, like everything on the bomb. */
  label: string;
  /** Written on the key; a drawing goes in as children instead. */
  text?: string;
  /** Pressed in for good: it takes no second touch. */
  spent?: boolean;
  onPress: () => void;
  children?: ReactNode;
  testID: string;
};

/** A key of the toy bomb: light, large, with dark ink on it in both color schemes. */
export function Key({ label, text, spent = false, onPress, children, testID, ...rest }: Props) {
  return (
    <Pressable
      role="button"
      aria-label={label}
      aria-disabled={spent}
      disabled={spent}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.key,
        { backgroundColor: pressed || spent ? BombColors.keyPressed : BombColors.key },
      ]}
      {...rest}>
      {text ? (
        <ThemedText
          type="button"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.text, spent && styles.spent]}>
          {text}
        </ThemedText>
      ) : null}
      {children}
    </Pressable>
  );
}

const { bomb } = Layout.books;

const styles = StyleSheet.create({
  key: {
    flex: 1,
    minHeight: bomb.key,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.two,
    borderRadius: bomb.radius,
    borderWidth: bomb.border,
    borderColor: BombColors.ink,
  },
  text: { color: BombColors.ink, fontSize: bomb.keyText, lineHeight: bomb.keyText * 1.3 },
  spent: { opacity: 0.45 },
});
