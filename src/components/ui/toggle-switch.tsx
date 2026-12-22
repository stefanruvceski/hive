import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Layout } from '@/constants/theme';
import { useTheme, useThemeEffects } from '@/hooks/use-theme';

/** How far the knob slides from off to on. */
const travel = Layout.switch.width - Layout.switch.knob - 2 * Layout.switch.padding;

type Props = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  /** Accessible name; the row shows the visible label. */
  label: string;
  testID: string;
};

// The track is 31 high; the slop brings the touch target to 49 (agent-rules/12).
const hitSlop = { top: 9, bottom: 9, left: 4, right: 4 };

/** The white knob; it slides across when the value changes. */
function Knob({ value }: { value: boolean }) {
  const theme = useTheme();
  const effects = useThemeEffects();
  const x = useSharedValue(value ? travel : 0);
  useEffect(() => {
    x.set(withTiming(value ? travel : 0, { duration: 160, reduceMotion: ReduceMotion.System }));
  }, [value, x]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <Animated.View
      style={[
        styles.knob,
        { backgroundColor: theme.switchKnob, boxShadow: effects.switchKnobShadow },
        slide,
      ]}
    />
  );
}

function useTrackColor(value: boolean) {
  const theme = useTheme();
  return { backgroundColor: value ? theme.accentStrong : theme.switchOff };
}

/** How the switch looks, for a row that is the switch as a whole (Settings). */
export function ToggleTrack({ value }: { value: boolean }) {
  const color = useTrackColor(value);
  return (
    <View style={[styles.track, color]}>
      <Knob value={value} />
    </View>
  );
}

/**
 * On/off switch drawn from the design (docs/design/canvas/Settings.dc.html): teal track when on,
 * white knob. Drawn, not `@expo/ui`, so it looks the same on iOS and Android (agent-rules/03 §4).
 */
export function ToggleSwitch({ value, onValueChange, label, testID }: Props) {
  const color = useTrackColor(value);
  return (
    <Pressable
      role="switch"
      aria-checked={value}
      aria-label={label}
      hitSlop={hitSlop}
      onPress={() => onValueChange(!value)}
      testID={testID}
      style={[styles.track, color]}>
      <Knob value={value} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: Layout.switch.width,
    height: Layout.switch.height,
    borderRadius: Layout.switch.height / 2,
    padding: Layout.switch.padding,
  },
  knob: {
    width: Layout.switch.knob,
    height: Layout.switch.knob,
    borderRadius: Layout.switch.knob / 2,
  },
});
