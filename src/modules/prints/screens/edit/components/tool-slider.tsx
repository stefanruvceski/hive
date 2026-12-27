import { Slider } from '@expo/ui/community/slider';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  label: string;
  value: number;
  min?: number;
  max?: number;
  /** What is shown beside the name; the number itself unless said otherwise. */
  shown?: string;
  onChange: (value: number) => void;
  testID: string;
};

/** A named slider in whole numbers. */
export function ToolSlider({ label, value, min = 0, max = 100, shown, onChange, testID }: Props) {
  const theme = useTheme();
  const change = (next: number) => {
    const whole = Math.round(next);
    if (whole !== value) onChange(whole);
  };
  return (
    <View>
      <View style={styles.names}>
        <ThemedText type="footnote" aria-hidden>
          {label}
        </ThemedText>
        <ThemedText type="footnote" themeColor="textSecondary" testID={`${testID}-value`}>
          {shown ?? String(value)}
        </ThemedText>
      </View>
      <Slider
        accessibilityLabel={label}
        value={value}
        minimumValue={min}
        maximumValue={max}
        onValueChange={change}
        minimumTrackTintColor={theme.accent}
        maximumTrackTintColor={theme.controlBorder}
        thumbTintColor={theme.accent}
        style={styles.slider}
        testID={testID}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  names: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
  slider: { width: '100%' },
});
