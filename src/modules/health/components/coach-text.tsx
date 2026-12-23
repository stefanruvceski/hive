import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

import { coachSections } from '../domain/coach';

/** The coach's answer: three short parts with their lines. */
export function CoachText({ text }: { text: string }) {
  return (
    <View style={styles.sections}>
      {coachSections(text).map((section) => (
        <View key={section.title ?? section.lines[0]} style={styles.section}>
          {section.title ? <ThemedText type="action">{section.title}</ThemedText> : null}
          {section.lines.map((line) => (
            <ThemedText key={line} type="hint">
              {line}
            </ThemedText>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  sections: { gap: Spacing.two },
  section: { gap: Spacing.half },
});
