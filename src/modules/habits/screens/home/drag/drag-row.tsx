import { type ReactNode, type RefObject, useEffect, useRef } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { Layout } from '@/constants/theme';

import { type HostView, useDragHandlers, useLiftedKey } from './list-drag';
import type { TimeOfDay } from '../../../data/schema';

/**
 * Registers a part of the day (its header-and-card box and its card) as a place rows can drop,
 * and says whether a row is being dragged now (the empty parts then show as drop places).
 */
export function useDropPart(
  timeOfDay: TimeOfDay,
  section: RefObject<HostView | null>,
  card: RefObject<HostView | null>,
  enabled: boolean,
) {
  const handlers = useDragHandlers();
  const register = enabled ? handlers?.registerPart : undefined;
  useEffect(() => {
    if (!register) return;
    return register(timeOfDay, section, card);
  }, [register, timeOfDay, section, card]);
  return useLiftedKey() !== null;
}

type Props = {
  /** `habit-<id>` or `todo-<id>`. */
  dragKey: string;
  timeOfDay: TimeOfDay;
  /** Draws what follows the finger: the same row again. Only called when a drag starts. */
  ghost: () => ReactNode;
  /** Width at the end of the row where a long press belongs to the row's own control. */
  controlInset?: number;
  children: ReactNode;
};

/**
 * Long press (350 ms) lifts the row and a drag moves it; a tap, a swipe or a scroll that starts
 * before the press passes through untouched, so the checks, swipe buttons and scrolling work (#60).
 */
export function DragRow({ dragKey, timeOfDay, ghost, controlInset = 0, children }: Props) {
  const handlers = useDragHandlers();
  const ref = useRef<HostView>(null);
  const register = handlers?.registerRow;
  useEffect(() => {
    if (!register) return;
    return register(dragKey, timeOfDay, ref);
  }, [register, dragKey, timeOfDay]);
  const lifted = useLiftedKey() === dragKey;

  const pan = usePanGesture({
    runOnJS: true,
    enabled: handlers !== null,
    activateAfterLongPress: Layout.listDrag.longPressMs,
    hitSlop: { right: -controlInset },
    onActivate: (event) =>
      handlers?.begin(dragKey, ref, ghost, { x: event.absoluteX, y: event.absoluteY }),
    onUpdate: (event) => handlers?.update({ x: event.absoluteX, y: event.absoluteY }),
    onDeactivate: () => handlers?.finish(),
    onFinalize: (event) => {
      if (event.canceled) handlers?.cancel();
    },
  });

  return (
    <GestureDetector gesture={pan}>
      <View
        ref={ref}
        collapsable={false}
        style={lifted ? { opacity: Layout.listDrag.sourceOpacity } : undefined}>
        {children}
      </View>
    </GestureDetector>
  );
}
