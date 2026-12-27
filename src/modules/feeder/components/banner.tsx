import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';

type Props = {
  title: string;
  text: string;
  action?: { label: string; onPress: () => void; disabled?: boolean };
  testID: string;
};

/** Something the user has to know, above everything else on the screen. */
export function Banner({ title, text, action, testID }: Props) {
  return (
    <GlassSurface kind="glass" radius={Layout.radius.row} testID={testID}>
      <View style={styles.content} role="alert">
        <ThemedText type="section">{title}</ThemedText>
        <ThemedText type="hint">{text}</ThemedText>
        {action ? (
          <TextButton
            label={action.label}
            align="start"
            disabled={action.disabled ?? false}
            onPress={action.onPress}
            testID={`${testID}-action`}
          />
        ) : null}
      </View>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Spacing.one },
});
