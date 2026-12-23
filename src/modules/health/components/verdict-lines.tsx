import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

import { LevelDot } from './level-dot';
import type { Verdict } from '../domain/verdicts';

/** How a workout went: the headline, the numbers behind it, and what to do next time. */
export function VerdictLines({ verdict }: { verdict: Verdict }) {
  return (
    <View style={styles.verdict}>
      {/* The card says "Done" already; the lines say what it came to. */}
      {verdict.headline === 'Done' && verdict.lines.length > 0 ? null : (
        <View style={styles.headline}>
          <LevelDot level={verdict.level} />
          <ThemedText type="action" testID="health-verdict">
            {verdict.headline}
          </ThemedText>
        </View>
      )}
      {verdict.lines.map((line) => (
        <ThemedText key={line} type="hint">
          {line}
        </ThemedText>
      ))}
      {verdict.tip ? (
        <ThemedText type="hint" themeColor="textSecondary">
          {verdict.tip}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  verdict: { gap: Spacing.one },
  headline: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
