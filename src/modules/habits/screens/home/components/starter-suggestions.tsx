import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { Icon } from '@/components/ui/icon';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { tapHaptic } from '@/lib/haptics';

import { type Suggestion, starterSuggestions } from '../../../domain/suggestions';

type Props = {
  /** The chosen suggestions' ids; the button waits for it to finish. */
  onAdd: (ids: ReadonlySet<string>) => Promise<void> | void;
};

/** Ready-made habits to pick from on the first open: tick a few, add them in one tap. */
export function StarterSuggestions({ onAdd }: Props) {
  const theme = useTheme();
  const ripple = useRipple();
  const [busy, setBusy] = useState(false);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setChosen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <View style={styles.container} testID="habits-suggestions">
      <ThemedText type="headline" role="heading">
        Or start with a few
      </ThemedText>
      <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.card}>
        {starterSuggestions.map((item: Suggestion) => {
          const checked = chosen.has(item.id);
          return (
            // The whole row is the checkbox: one stop for a screen reader, one big target.
            <Pressable
              key={item.id}
              role="checkbox"
              aria-checked={checked}
              aria-label={`Add ${item.name}`}
              android_ripple={ripple}
              onPress={() => {
                tapHaptic();
                toggle(item.id);
              }}
              testID={`habits-suggestion-${item.id}`}
              style={({ pressed }) => [styles.row, pressFade(pressed)]}>
              <ThemedText aria-hidden>{item.emoji}</ThemedText>
              <ThemedText style={styles.name}>{item.name}</ThemedText>
              <View
                style={[
                  styles.check,
                  { borderColor: theme.accentStrong },
                  checked && { backgroundColor: theme.accentStrong },
                ]}
                testID={`habits-suggestion-check-${item.id}`}>
                {checked && (
                  <Icon
                    name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                    size={Layout.control.glyph}
                    tintColor={theme.background}
                  />
                )}
              </View>
            </Pressable>
          );
        })}
      </GlassSurface>
      <PrimaryButton
        label={chosen.size > 0 ? `Add ${chosen.size} selected` : 'Pick some to add'}
        disabled={busy || chosen.size === 0}
        onPress={() => {
          setBusy(true);
          void Promise.resolve(onAdd(chosen)).finally(() => setBusy(false));
        }}
        testID="habits-suggestions-add"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch', gap: Spacing.three },
  card: { overflow: 'hidden' },
  row: {
    minHeight: Layout.minTouchAndroid,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Layout.listRow.paddingHorizontal,
  },
  check: {
    width: Layout.listRow.icon.size,
    height: Layout.listRow.icon.size,
    borderRadius: Layout.listRow.icon.size / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { flex: 1 },
});
