import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { BombColors, Layout } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ShapeView } from './shape-view';
import type { Mood } from '../../../domain/bomb';
import { bombDrawing, sparkDrawing } from '../../../domain/bomb-shapes';

type Props = {
  mood: Mood;
  /** Every new mistake shakes it once. */
  mistakes: number;
  size?: number;
};

/** A shake is a few swings that die out, half a second in all. */
const SHAKE = { by: 8, swings: 4, duration: 500 } as const;

/** The bomb: a round toy with a fuse and a face that shows how it is doing. */
export function BombArt({ mood, mistakes, size = Layout.books.bomb.art }: Props) {
  const theme = useTheme();
  const still = useReducedMotion();
  /** How far the last shake is, 0 to 1. */
  const shake = useSharedValue(1);
  useEffect(() => {
    if (mistakes === 0 || still) return;
    shake.set(0);
    shake.set(withTiming(1, { duration: SHAKE.duration }));
  }, [mistakes, still, shake]);
  const shaken = useAnimatedStyle(() => {
    const done = shake.get();
    const swing = Math.sin(done * SHAKE.swings * 2 * Math.PI);
    return { transform: [{ translateX: swing * SHAKE.by * (1 - done) }] };
  });
  return (
    <Animated.View style={[{ width: size, height: size }, shaken]} testID="books-bomb-art">
      {/* Black on a dark screen would be lost: the bomb stands on a light plate. */}
      <View style={[styles.plate, { backgroundColor: theme.photoPaper, borderRadius: size / 2 }]} />
      <ShapeView drawing={bombDrawing(mood)} size={size} paper={theme.photoPaper} />
      {mood === 'calm' || mood === 'gone' ? null : (
        <View style={styles.over}>
          <ShapeView drawing={sparkDrawing} size={size} ink={BombColors.spark} />
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  plate: StyleSheet.absoluteFill,
  over: StyleSheet.absoluteFill,
});
