import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';

import type { Check, ClearName } from '../../../domain/clear-names';
import { slug } from '../../../domain/price-chart';

const reasons: Record<Check, string> = {
  size: 'The sizes differ. Tap if it is one product anyway.',
  price: 'The prices are far apart. Tap if it is one product anyway.',
};

type Props = { name: ClearName; on: boolean; onPress: () => void };

/** One product as it will be called, over what the receipts print; a tap takes it or leaves it. */
export function NameRow({ name, on, onPress }: Props) {
  const ripple = useRipple();
  const reason = name.check ? reasons[name.check] : null;
  return (
    <GlassSurface kind="glass" blur={false} radius={Layout.radius.row}>
      <Pressable
        role="checkbox"
        aria-checked={on}
        aria-label={[name.name, `printed as ${name.printed.join(', ')}`, reason]
          .filter(Boolean)
          .join('. ')}
        onPress={onPress}
        android_ripple={ripple}
        testID={`wallet-clear-names-row-${slug(name.key)}`}
        style={({ pressed }) => [styles.row, pressFade(pressed)]}>
        <ThemedText>{on ? '☑' : '☐'}</ThemedText>
        <View style={styles.texts}>
          <ThemedText>{name.name}</ThemedText>
          {name.printed.map((printed) => (
            <ThemedText key={printed} type="footnote">
              {printed}
            </ThemedText>
          ))}
          {reason ? (
            <ThemedText type="footnote" themeColor="danger">
              {reason}
            </ThemedText>
          ) : null}
        </View>
      </Pressable>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Layout.listRow.gap,
    minHeight: Layout.listRow.minHeight,
    paddingHorizontal: Layout.listRow.paddingHorizontal,
    paddingVertical: Spacing.two,
    // Keeps the ripple inside the corners.
    borderRadius: Layout.radius.row,
    overflow: 'hidden',
  },
  texts: { flex: 1, gap: Spacing.half },
});
