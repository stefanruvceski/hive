import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';

import type { Entry } from '../../../data/queries';
import { entryAmount, entryTitle, type Labels } from '../../../domain/labels';

type Props = { entry: Entry; labels: Labels; onPress: () => void };

/** One entry found: what, when and how much, with money in and out told apart. */
export function SearchResult({ entry, labels, onPress }: Props) {
  const formatDate = useFormatDate();
  const ripple = useRipple();
  const title = entry.itemName ?? entryTitle(entry, labels);
  const detail = [
    formatDate(entry.date),
    entry.itemName ? entryTitle(entry, labels) : null,
    entry.note,
  ]
    .filter(Boolean)
    .join(' · ');
  const { text, moneyIn } = entryAmount(entry);
  return (
    <GlassSurface kind="glass" blur={false} radius={Layout.radius.row}>
      <Pressable
        role="button"
        aria-label={[title, text, moneyIn ? 'money in' : null, detail].filter(Boolean).join(', ')}
        onPress={onPress}
        android_ripple={ripple}
        testID={`money-search-result-${entry.id}`}
        style={({ pressed }) => [styles.row, pressFade(pressed)]}>
        <View style={styles.text}>
          <ThemedText>{title}</ThemedText>
          <ThemedText type="footnote" themeColor="textTertiary">
            {detail}
          </ThemedText>
        </View>
        <ThemedText themeColor={moneyIn ? 'accentText' : 'text'} style={styles.amount}>
          {text}
        </ThemedText>
      </Pressable>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: Layout.minTouchAndroid,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  text: { flex: 1 },
  amount: { flexShrink: 0, maxWidth: '50%', textAlign: 'right' },
});
