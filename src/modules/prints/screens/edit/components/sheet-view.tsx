import { type Ref, useRef, useState } from 'react';
import { type AccessibilityActionEvent, StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useRotationGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';

import { useTheme } from '@/hooks/use-theme';
import { countLabel } from '@/utils/plural';

import { CaptionArt, type CaptionDrawing } from './caption-art';
import { SheetCanvas } from './sheet-canvas';
import type { PickedPhoto } from '../../../data/photo-files';
import { draggedView, layoutOf, type Slot, slotAt, zoomedView } from '../../../domain/arrange';
import { visibleOf } from '../../../domain/papers';
import { changePhoto, clampPlace, type Sheet, type SheetPhoto } from '../../../domain/sheet';

type Props = {
  sheet: Sheet;
  photos: readonly PickedPhoto[];
  /** On screen, in points. */
  width: number;
  height: number;
  selected: string | null;
  onSelect: (id: string) => void;
  onChangePhoto: (photo: SheetPhoto) => void;
  plain: boolean;
  onFailed: () => void;
  captionRef: Ref<CaptionDrawing>;
};

/** A screen reader's way to do what fingers do to the chosen photo. */
const actions = [
  { name: 'closer', label: 'Make larger' },
  { name: 'wider', label: 'Make smaller' },
  { name: 'left', label: 'Move left' },
  { name: 'right', label: 'Move right' },
  { name: 'up', label: 'Move up' },
  { name: 'down', label: 'Move down' },
];
const ZOOM_STEP = 1.2;

/** The photo as the fingers have it, before the change counts as one step to undo. */
type Held = { photo: SheetPhoto; slot: Slot; fingers: number };

/** The sheet on screen. Tap a photo to choose it; drag, pinch and (placed freely) turn it. */
export function SheetView({
  sheet,
  photos,
  width,
  height,
  selected,
  onSelect,
  onChangePhoto,
  plain,
  onFailed,
  captionRef,
}: Props) {
  const theme = useTheme();
  const [live, setLive] = useState<SheetPhoto | null>(null);
  const held = useRef<Held | null>(null);
  const shown = live ? changePhoto(sheet, live.id, () => live) : sheet;
  const layout = layoutOf(shown);
  const area = visibleOf(layout.page);
  const scale = area.width / width;
  const free = sheet.arrangement.kind === 'free';

  const photoOf = (slot: Slot | undefined) => sheet.photos.find(({ id }) => id === slot?.photo);
  const slotUnder = (x: number, y: number) =>
    slotAt(layoutOf(sheet), area.x + x * scale, area.y + y * scale);

  const choose = (x: number, y: number) => {
    const slot = slotUnder(x, y);
    if (slot) onSelect(slot.photo);
  };
  // The first gesture to begin takes hold of the photo; the last to end lets go of it.
  const take = (x: number, y: number) => {
    if (held.current) {
      held.current.fingers += 1;
      return;
    }
    const slot = slotUnder(x, y);
    const photo = photoOf(slot);
    if (!slot || !photo) return;
    held.current = { photo, slot, fingers: 1 };
    onSelect(photo.id);
  };
  const change = (edit: (photo: SheetPhoto, slot: Slot) => SheetPhoto) => {
    if (!held.current) return;
    const photo = edit(held.current.photo, held.current.slot);
    held.current.photo = photo;
    setLive(photo);
  };
  const letGo = () => {
    if (!held.current) return;
    held.current.fingers -= 1;
    if (held.current.fingers > 0) return;
    onChangePhoto(held.current.photo);
    held.current = null;
    setLive(null);
  };

  const moved = (photo: SheetPhoto, slot: Slot, dx: number, dy: number): SheetPhoto =>
    free
      ? {
          ...photo,
          place: clampPlace({
            ...photo.place,
            x: photo.place.x + (dx * scale) / area.width,
            y: photo.place.y + (dy * scale) / area.height,
          }),
        }
      : { ...photo, view: draggedView(photo, slot, dx * scale, dy * scale) };
  const sized = (photo: SheetPhoto, slot: Slot, by: number): SheetPhoto =>
    free
      ? { ...photo, place: clampPlace({ ...photo.place, size: photo.place.size * by }) }
      : { ...photo, view: zoomedView(photo, slot, by) };

  const drag = (dx: number, dy: number) => change((photo, slot) => moved(photo, slot, dx, dy));
  const pinched = (by: number) => change((photo, slot) => sized(photo, slot, by));
  const turned = (by: number) =>
    change((photo) => ({
      ...photo,
      place: clampPlace({ ...photo.place, angle: photo.place.angle + (by * 180) / Math.PI }),
    }));

  const tap = useTapGesture({
    onActivate: (event) => {
      'worklet';
      scheduleOnRN(choose, event.x, event.y);
    },
  });
  const pan = usePanGesture({
    onActivate: (event) => {
      'worklet';
      // Where the finger came down, not where it had got to.
      scheduleOnRN(take, event.x - event.translationX, event.y - event.translationY);
    },
    onUpdate: (event) => {
      'worklet';
      scheduleOnRN(drag, event.changeX, event.changeY);
    },
    onDeactivate: () => {
      'worklet';
      scheduleOnRN(letGo);
    },
  });
  const pinch = usePinchGesture({
    onActivate: (event) => {
      'worklet';
      scheduleOnRN(take, event.focalX, event.focalY);
    },
    onUpdate: (event) => {
      'worklet';
      scheduleOnRN(pinched, event.scaleChange);
    },
    onDeactivate: () => {
      'worklet';
      scheduleOnRN(letGo);
    },
  });
  const rotation = useRotationGesture({
    enabled: free,
    onActivate: (event) => {
      'worklet';
      scheduleOnRN(take, event.anchorX, event.anchorY);
    },
    onUpdate: (event) => {
      'worklet';
      scheduleOnRN(turned, event.rotationChange);
    },
    onDeactivate: () => {
      'worklet';
      scheduleOnRN(letGo);
    },
  });
  const gesture = useSimultaneousGestures(tap, pan, pinch, rotation);

  const act = ({ nativeEvent }: AccessibilityActionEvent) => {
    const slot = layout.slots.find(({ photo }) => photo === selected);
    const photo = photoOf(slot);
    if (!slot || !photo) return;
    const step = width / 12;
    const edits: Readonly<Record<string, () => SheetPhoto>> = {
      closer: () => sized(photo, slot, ZOOM_STEP),
      wider: () => sized(photo, slot, 1 / ZOOM_STEP),
      left: () => moved(photo, slot, -step, 0),
      right: () => moved(photo, slot, step, 0),
      up: () => moved(photo, slot, 0, -step),
      down: () => moved(photo, slot, 0, step),
    };
    const edit = edits[nativeEvent.actionName];
    if (edit) onChangePhoto(edit());
  };

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        role="img"
        aria-label={`Your sheet with ${countLabel(sheet.photos.length, 'photo')}`}
        accessibilityActions={selected ? actions : []}
        onAccessibilityAction={act}
        style={[styles.sheet, { width, height, backgroundColor: theme.photoPaper }]}
        testID="prints-edit-sheet">
        {/* A surface has one size: another paper gets a new one. */}
        <SheetCanvas
          key={`${width}x${height}`}
          sheet={shown}
          photos={photos}
          plain={plain}
          onFailed={onFailed}
        />
        {sheet.caption ? (
          <CaptionArt ref={captionRef} caption={sheet.caption} page={layout.page} />
        ) : null}
        {sheet.photos.length > 1
          ? layout.slots
              .filter(({ photo }) => photo === selected)
              .map((slot, i) => (
                <View
                  key={i}
                  pointerEvents="none"
                  style={[
                    styles.chosen,
                    {
                      borderColor: theme.accent,
                      left: (slot.x - slot.width / 2 - area.x) / scale,
                      top: (slot.y - slot.height / 2 - area.y) / scale,
                      width: slot.width / scale,
                      height: slot.height / scale,
                      transform: [{ rotate: `${slot.angle}deg` }],
                    },
                  ]}
                />
              ))
          : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  sheet: { alignSelf: 'center', overflow: 'hidden' },
  chosen: { position: 'absolute', borderWidth: 3 },
});
