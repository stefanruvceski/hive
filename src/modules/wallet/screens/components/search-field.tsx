import { StyleSheet, TextInput, View } from 'react-native';

import { GlassSurface } from '@/components/ui/glass-surface';
import { TextButton } from '@/components/ui/text-button';
import { Fonts, Layout } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  /** What is searched ("Search receipts"), for screen readers. */
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (text: string) => void;
  testID: string;
};

/** The search box above a list, with Clear while it holds something. */
export function SearchField({ label, placeholder, value, onChangeText, testID }: Props) {
  const theme = useTheme();
  return (
    <GlassSurface kind="glass" radius={Layout.radius.row}>
      <View style={styles.row}>
        <TextInput
          aria-label={label}
          placeholder={placeholder}
          placeholderTextColor={theme.textQuaternary}
          selectionColor={theme.accent}
          value={value}
          onChangeText={onChangeText}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          maxLength={100}
          testID={testID}
          style={[styles.input, { color: theme.text }]}
        />
        {value ? (
          <TextButton label="Clear" onPress={() => onChangeText('')} testID={`${testID}-clear`} />
        ) : null}
      </View>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Layout.listRow.paddingHorizontal,
  },
  input: { flex: 1, minHeight: Layout.listRow.minHeight, fontFamily: Fonts.sans, fontSize: 17 },
});
