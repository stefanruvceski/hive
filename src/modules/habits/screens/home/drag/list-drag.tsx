// Drag a row of the Habits list (#60): one controller per screen. When a drag starts it measures
// the parts of the day and their rows (in the content's own coordinates), then follows the finger
// with a lifted copy, shows an insertion line, auto-scrolls near the edges and hands the drop to
// `onDrop`. The drop rules are pure, in domain/reorder.ts; the gesture is `DragRow`.
import {
  type ComponentRef,
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  cancelAnimation,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Layout } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { liftHaptic } from '@/lib/haptics';

import type { TimeOfDay } from '../../../data/schema';
import {
  type DropTarget,
  hitTest,
  indicatorFor,
  type PartLayout,
  type Rect,
  scrollBy,
  scrollLimit,
} from '../../../domain/reorder';

/** What a ref to a View holds (the component type itself is not the instance). */
export type HostView = ComponentRef<typeof View>;
type Point = { x: number; y: number };
type Ref = RefObject<HostView | null>;
type SharedNumber = ReturnType<typeof useSharedValue<number>>;

type Active = { key: string; rect: Rect; ghost: ReactNode };
type Session = Active & {
  parts: PartLayout[];
  grab: Point;
  /** The content view's top-left in the scroll view's content, and the scroll view on screen. */
  origin: Point;
  frame: Rect;
  /** How far the list can scroll: past it iOS would show blank space under the last row. */
  maxScroll: number;
};

type Motion = { x: SharedNumber; y: SharedNumber; scale: SharedNumber; opacity: SharedNumber };

/** What rows and parts need to take part in a drag. Never changes, so a drag redraws no row. */
export type DragHandlers = {
  registerRow: (key: string, timeOfDay: TimeOfDay, ref: Ref) => () => void;
  registerPart: (timeOfDay: TimeOfDay, section: Ref, card: Ref) => () => void;
  /** `ghost` draws the lifted copy; it is only called when a drag starts. */
  begin: (key: string, source: Ref, ghost: () => ReactNode, at: Point) => void;
  update: (at: Point) => void;
  finish: () => void;
  cancel: () => void;
};

/** Where the row would drop now: changes on every hover, so only the insertion line reads it. */
type Hover = { parts: PartLayout[]; target: DropTarget | null } | null;
type HoverStore = {
  get: () => Hover;
  set: (next: Hover) => void;
  subscribe: (listener: () => void) => () => void;
};

function createHoverStore(): HoverStore {
  let current: Hover = null;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (next) => {
      if (next === current) return;
      current = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type ListDrag = {
  scrollEnabled: boolean;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  active: Active | null;
  handlers: DragHandlers;
  hover: HoverStore;
  motion: Motion;
};

const HandlersContext = createContext<DragHandlers | null>(null);
const LiftedContext = createContext<string | null>(null);

/** Gives the rows under it the drag: the handlers, and which row is lifted (twice per drag). */
export function ListDragProvider({
  handlers,
  lifted,
  children,
}: {
  handlers: DragHandlers;
  lifted: string | null;
  children: ReactNode;
}) {
  return (
    <HandlersContext value={handlers}>
      <LiftedContext value={lifted}>{children}</LiftedContext>
    </HandlersContext>
  );
}

/** Null outside the Habits list's provider, so rows still render (and just don't drag). */
export const useDragHandlers = () => useContext(HandlersContext);
/** The key of the row being dragged, or null. */
export const useLiftedKey = () => useContext(LiftedContext);

const measureLayout = (view: HostView, relativeTo: HostView) =>
  new Promise<Rect | null>((resolve) =>
    view.measureLayout(
      relativeTo,
      (x, y, width, height) => resolve({ x, y, width, height }),
      () => resolve(null),
    ),
  );
const measureWindow = (view: HostView) =>
  new Promise<Rect>((resolve) =>
    view.measureInWindow((x, y, width, height) => resolve({ x, y, width, height })),
  );
const nextFrames = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );

const sameTarget = (a: DropTarget | null, b: DropTarget | null) =>
  a?.timeOfDay === b?.timeOfDay && a?.index === b?.index;

export function useListDragController({
  scrollRef,
  contentRef,
  onDrop,
}: {
  scrollRef: RefObject<ComponentRef<typeof ScrollView> | null>;
  contentRef: Ref;
  onDrop: (key: string, target: DropTarget) => void;
}): ListDrag {
  const reduceMotion = useReducedMotion();
  const rows = useRef(new Map<symbol, { key: string; timeOfDay: TimeOfDay; ref: Ref }>());
  const parts = useRef(new Map<symbol, { timeOfDay: TimeOfDay; section: Ref; card: Ref }>());
  const scrollY = useRef(0);
  const finger = useRef<Point>({ x: 0, y: 0 });
  const session = useRef<Session | null>(null);
  const starting = useRef(0);
  const targetRef = useRef<DropTarget | null>(null);
  const scrollTimer = useRef<ReturnType<typeof setInterval>>(undefined);
  const [active, setActive] = useState<Active | null>(null);
  const [hover] = useState(createHoverStore);
  // The latest drop handler, so a change of the list does not hand every row new handlers.
  const dropHandler = useRef(onDrop);
  useEffect(() => {
    dropHandler.current = onDrop;
  });
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const registerRow: DragHandlers['registerRow'] = (key, timeOfDay, ref) => {
    const id = Symbol('row');
    rows.current.set(id, { key, timeOfDay, ref });
    return () => void rows.current.delete(id);
  };
  const registerPart: DragHandlers['registerPart'] = (timeOfDay, section, card) => {
    const id = Symbol('part');
    parts.current.set(id, { timeOfDay, section, card });
    return () => void parts.current.delete(id);
  };

  const measureParts = async (): Promise<PartLayout[]> => {
    const root = contentRef.current;
    if (!root) return [];
    const rowList = [...rows.current.values()];
    const measured = await Promise.all(
      [...parts.current.values()].map(async ({ timeOfDay, section, card }) => {
        const [rect, cardRect] = await Promise.all([
          section.current ? measureLayout(section.current, root) : null,
          card.current ? measureLayout(card.current, root) : null,
        ]);
        if (!rect || !cardRect) return null;
        const inPart = await Promise.all(
          rowList
            .filter((row) => row.timeOfDay === timeOfDay)
            .map(async ({ key, ref }) => ({
              key,
              rect: ref.current ? await measureLayout(ref.current, root) : null,
            })),
        );
        return {
          timeOfDay,
          rect,
          card: cardRect,
          rows: inPart
            .flatMap((row) => (row.rect ? [{ key: row.key, rect: row.rect }] : []))
            .sort((a, b) => a.rect.y - b.rect.y),
        };
      }),
    );
    return measured.flatMap((part) => (part ? [part] : [])).sort((a, b) => a.rect.y - b.rect.y);
  };

  /** Moves the lifted copy under the finger and finds the place it would drop on. */
  const follow = () => {
    const s = session.current;
    if (!s) return;
    const point = {
      x: finger.current.x - s.origin.x,
      y: finger.current.y - s.frame.y + scrollY.current - s.origin.y,
    };
    x.set(point.x - s.grab.x);
    y.set(point.y - s.grab.y);
    if (s.parts.length === 0) return;
    const next = hitTest(s.key, point.y, s.parts);
    if (!sameTarget(next, targetRef.current)) {
      targetRef.current = next;
      hover.set({ parts: s.parts, target: next });
    }
  };

  const stop = () => clearInterval(scrollTimer.current);

  const clear = () => {
    stop();
    session.current = null;
    targetRef.current = null;
    setActive(null);
    hover.set(null);
  };

  useEffect(() => stop, []);
  // Leaving the screen mid-drag also stops the lift and settle animations.
  useEffect(
    () => () => {
      for (const value of [x, y, scale, opacity]) cancelAnimation(value);
    },
    [x, y, scale, opacity],
  );

  const begin: DragHandlers['begin'] = (key, source, drawGhost, at) => {
    finger.current = at;
    const token = ++starting.current;
    const root = contentRef.current;
    const scroller = scrollRef.current;
    const sourceView = source.current;
    if (!root || !scroller || !sourceView) return;
    void Promise.all([
      measureLayout(sourceView, root),
      measureWindow(root),
      measureWindow(scroller),
    ]).then(async ([rect, rootWindow, frame]) => {
      // The gesture may have ended while the measuring was under way.
      if (!rect || token !== starting.current) return;
      const origin = { x: rootWindow.x, y: rootWindow.y - frame.y + scrollY.current };
      const grab = {
        x: at.x - origin.x - rect.x,
        y: at.y - frame.y + scrollY.current - origin.y - rect.y,
      };
      const ghost = drawGhost();
      const maxScroll = scrollLimit({
        contentEnd: origin.y + rootWindow.height,
        viewport: frame.height,
        scrolled: scrollY.current,
      });
      session.current = { key, rect, ghost, parts: [], grab, origin, frame, maxScroll };
      x.set(rect.x);
      y.set(rect.y);
      liftHaptic();
      const { liftScale, liftOpacity } = Layout.listDrag;
      scale.set(reduceMotion ? 1 : withTiming(liftScale));
      opacity.set(liftOpacity);
      // The empty parts of the day appear as drop places; measure once they are laid out.
      setActive({ key, rect, ghost });
      await nextFrames();
      const s = session.current;
      if (!s || token !== starting.current) return;
      s.parts = await measureParts();
      if (session.current !== s || token !== starting.current) return;
      hover.set({ parts: s.parts, target: null });
      follow();
      scrollTimer.current = setInterval(() => {
        const { edge, scrollStep } = Layout.listDrag;
        const live = session.current;
        if (!live) return;
        const above = finger.current.y < live.frame.y + edge;
        const below = finger.current.y > live.frame.y + live.frame.height - edge;
        const by = above ? -scrollStep : below ? scrollStep : 0;
        const next = scrollBy(scrollY.current, by, live.maxScroll);
        if (by !== 0 && next !== scrollY.current) {
          scrollRef.current?.scrollTo({ y: next, animated: false });
        }
      }, 16);
    });
  };

  const update: DragHandlers['update'] = (at) => {
    finger.current = at;
    follow();
  };

  /** Ends the drag: the drop goes out, or the copy just disappears. */
  const end = (apply: boolean) => {
    starting.current += 1;
    const s = session.current;
    const dropAt = targetRef.current;
    clear();
    if (apply && s && dropAt) dropHandler.current(s.key, dropAt);
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = event.nativeEvent.contentOffset.y;
    follow();
  };

  return {
    scrollEnabled: active === null,
    onScroll,
    active,
    handlers: {
      registerRow,
      registerPart,
      begin,
      update,
      finish: () => end(true),
      cancel: () => end(false),
    },
    hover,
    motion: { x, y, scale, opacity },
  };
}

type LayerProps = { active: Active | null; hover: HoverStore; motion: Motion };

/** The lifted copy and the insertion line; last child of the content view. */
export function DragLayer({ active, hover, motion }: LayerProps) {
  if (!active) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="habits-drag-layer">
      <Lifted active={active} motion={motion} />
      {/* Over the lifted copy, which is right on top of the place it would drop. */}
      <DropLine dragKey={active.key} hover={hover} />
    </View>
  );
}

function Lifted({ active, motion }: { active: Active; motion: Motion }) {
  const { x, y, scale, opacity } = motion;
  // Physical left / top: these are measured coordinates, not layout in a direction.
  const lifted = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }],
    opacity: opacity.get(),
  }));
  return (
    <Animated.View
      style={[{ position: 'absolute', left: 0, top: 0, width: active.rect.width }, lifted]}
      testID="habits-drag-ghost">
      {active.ghost}
    </Animated.View>
  );
}

function DropLine({ dragKey, hover }: { dragKey: string; hover: HoverStore }) {
  const theme = useTheme();
  const now = useSyncExternalStore(hover.subscribe, hover.get, hover.get);
  const line = now?.target ? indicatorFor(dragKey, now.target, now.parts) : null;
  const thickness = Layout.listDrag.indicator;
  if (!line) return null;
  return (
    <View
      style={{
        position: 'absolute',
        left: line.x,
        top: line.y - thickness / 2,
        width: line.width,
        height: thickness,
        borderRadius: thickness,
        backgroundColor: theme.accentStrong,
      }}
      testID="habits-drop-indicator"
    />
  );
}
