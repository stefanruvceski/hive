import { Image } from 'expo-image';
import { useEffect } from 'react';
import { type AccessibilityActionEvent, StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useTheme } from '@/hooks/use-theme';

import type { PickedPhoto } from '../../../data/photo-files';
import { centered, clampView, type CropView, panned, photoLayout } from '../../../domain/crop';
import type { Page } from '../../../domain/papers';

type Props = {
  photo: PickedPhoto;
  page: Page;
  /** The paper on screen, and its white border when it has one. */
  paper: { width: number; height: number; borderX: number; borderY: number };
  view: CropView;
  onChange: (view: CropView) => void;
};

/** A screen reader's way to do what fingers do. */
const actions = [
  { name: 'closer', label: 'Zoom in' },
  { name: 'wider', label: 'Zoom out' },
  { name: 'left', label: 'Show more on the left' },
  { name: 'right', label: 'Show more on the right' },
  { name: 'up', label: 'Show more at the top' },
  { name: 'down', label: 'Show more at the bottom' },
];

export const ZOOM_STEP = 1.25;

/** The photo on its paper: drag and pinch it. What the frame shows is what gets printed. */
export function PhotoFrame({ photo, page, paper, view, onChange }: Props) {
  const theme = useTheme();
  const width = paper.width - 2 * paper.borderX;
  const height = paper.height - 2 * paper.borderY;
  const live = useSharedValue(view);

  // The buttons, another paper and the other way up change the view from outside. By value: a new
  // render in the middle of a drag (the printer's state is read every few seconds) changes nothing.
  const { zoom, x, y } = view;
  useEffect(() => {
    live.set({ zoom, x, y });
  }, [live, zoom, x, y]);

  const pan = usePanGesture({
    onUpdate: (event) => {
      live.set(panned(live.get(), event.changeX, event.changeY, photo, page, width));
    },
    onDeactivate: () => {
      scheduleOnRN(onChange, live.get());
    },
  });
  const pinch = usePinchGesture({
    onUpdate: (event) => {
      const now = live.get();
      live.set(clampView({ ...now, zoom: now.zoom * event.scaleChange }, photo, page));
    },
    onDeactivate: () => {
      scheduleOnRN(onChange, live.get());
    },
  });

  // Laid out once at zoom 1; the fingers only move and scale it, which costs no layout.
  const base = photoLayout(centered, photo, page, width);
  const moving = useAnimatedStyle(() => {
    const now = photoLayout(live.get(), photo, page, width);
    return {
      transform: [
        { translateX: now.left + (now.width - base.width) / 2 },
        { translateY: now.top + (now.height - base.height) / 2 },
        { scale: now.width / base.width },
      ],
    };
  });

  const act = ({ nativeEvent }: AccessibilityActionEvent) => {
    const step = width / 5;
    const moved = (dx: number, dy: number) => panned(view, dx, dy, photo, page, width);
    const zoomed = (by: number) => clampView({ ...view, zoom: view.zoom * by }, photo, page);
    if (nativeEvent.actionName === 'closer') onChange(zoomed(ZOOM_STEP));
    if (nativeEvent.actionName === 'wider') onChange(zoomed(1 / ZOOM_STEP));
    if (nativeEvent.actionName === 'left') onChange(moved(step, 0));
    if (nativeEvent.actionName === 'right') onChange(moved(-step, 0));
    if (nativeEvent.actionName === 'up') onChange(moved(0, step));
    if (nativeEvent.actionName === 'down') onChange(moved(0, -step));
  };

  return (
    <View
      style={[
        styles.paper,
        {
          width: paper.width,
          height: paper.height,
          paddingHorizontal: paper.borderX,
          paddingVertical: paper.borderY,
          backgroundColor: theme.photoPaper,
        },
      ]}>
      <GestureDetector gesture={useSimultaneousGestures(pan, pinch)}>
        <View
          accessible
          role="img"
          aria-label="Your photo on the paper"
          accessibilityActions={actions}
          onAccessibilityAction={act}
          style={[styles.frame, { width, height }]}
          testID="prints-edit-frame">
          <Animated.View style={[{ width: base.width, height: base.height }, moving]}>
            <Image source={{ uri: photo.uri }} contentFit="fill" style={StyleSheet.absoluteFill} />
          </Animated.View>
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  paper: { alignSelf: 'center' },
  frame: { overflow: 'hidden' },
});
