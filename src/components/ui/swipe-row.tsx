import { cloneElement, isValidElement, type ReactNode, useEffect, useState } from 'react';
import {
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ThemedText } from '@/components/themed-text';
import { Icon, type IconName } from '@/components/ui/icon';
import { Layout } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { type SwipeOutcome, type SwipeSide, swipeOutcome } from '@/utils/swipe';

/** One button's width; each panel holds one: Edit on the leading side, Archive/Delete on the trailing one. */
const buttonWidth = 80;
const leadingPanel = buttonWidth;
const trailingPanel = buttonWidth;
/**
 * The row settles on a critically damped spring that keeps the finger's speed: no overshoot, no
 * jerk. With Reduce Motion on it jumps to its place.
 */
const settle = (to: number, velocity = 0) => {
  'worklet';
  return withSpring(to, {
    velocity,
    damping: 28,
    stiffness: 320,
    mass: 1,
    overshootClamping: true,
    reduceMotion: ReduceMotion.System,
  });
};

type Props = {
  /** Which buttons are showing; the list keeps one row open at a time, as iOS lists do. */
  open: SwipeSide | null;
  onOpenChange: (side: SwipeSide | null) => void;
  onEdit: () => void;
  onArchive: () => void;
  /** The outer button's label (default "Archive"); its testID suffix stays `-archive`. */
  archiveLabel?: string;
  /** The outer button's icon (default a trash can). */
  archiveIcon?: IconName;
  /** The leading button's label and icon (default Edit, a pencil); its testID suffix stays `-edit`. */
  editLabel?: string;
  editIcon?: IconName;
  /** Off in reorder mode. */
  enabled: boolean;
  /** The row's name, for the buttons' accessible names. */
  name: string;
  /** Prefix of the buttons' testIDs, e.g. `habits-swipe-<id>`. */
  testID: string;
  /**
   * The row. A `Pressable` or `View` gets the two actions as custom accessibility actions; a row
   * component of the caller's own spreads what the function form hands it on the element that
   * carries the row's name.
   */
  children: ReactNode | ((actions: SwipeRowActions) => ReactNode);
};

/** The swipe's actions for a screen reader, which cannot swipe a row. */
export type SwipeRowActions = {
  accessibilityActions: AccessibilityActionInfo[];
  onAccessibilityAction: (event: AccessibilityActionEvent) => void;
};

/** Puts the actions on a plain row; one that brings its own, or a component of its own, is left alone. */
function withActions(row: ReactNode, actions: SwipeRowActions): ReactNode {
  if (!isValidElement<{ accessibilityActions?: unknown; accessible?: boolean }>(row)) return row;
  if (row.type !== Pressable && row.type !== View) return row;
  if (row.props.accessibilityActions !== undefined) return row;
  // Actions work only on an element a screen reader stops at; a plain View is not one by itself.
  return cloneElement(row, { accessible: row.props.accessible ?? true, ...actions });
}

const restingOffset = (side: SwipeSide | null) => {
  'worklet';
  return side === 'leading' ? leadingPanel : side === 'trailing' ? -trailingPanel : 0;
};

/**
 * Swipe a row like an iOS list: drag towards the start for Archive (Delete for a to-do), towards the
 * end for Edit. Let go early and the button stays; drag all the way and its action runs. Tap the
 * row to close it.
 */
export function SwipeRow({
  open,
  onOpenChange,
  onEdit,
  onArchive,
  archiveLabel = 'Archive',
  archiveIcon = { ios: 'trash', android: 'delete', web: 'delete' },
  editLabel = 'Edit',
  editIcon = { ios: 'pencil', android: 'edit', web: 'edit' },
  enabled,
  name,
  testID,
  children,
}: Props) {
  const [width, setWidth] = useState(useWindowDimensions().width);
  const x = useSharedValue(restingOffset(open));
  // Where the row was when the drag took hold, less how far the finger had already moved.
  const startX = useSharedValue(0);

  // The list closes this row when another one opens.
  useEffect(() => {
    x.set(settle(restingOffset(open)));
  }, [open, x]);

  // Runs on the JS thread once a drag ends: the list state and the row's actions live there.
  const release = (outcome: SwipeOutcome) => {
    if (outcome.kind === 'full') {
      onOpenChange(null);
      if (outcome.side === 'trailing') onArchive();
      else onEdit();
    } else {
      onOpenChange(outcome.kind === 'open' ? outcome.side : null);
    }
  };

  // The drag runs on the UI thread, so the row follows the finger even while JS is busy.
  const pan = usePanGesture({
    enabled,
    activeOffsetX: [-8, 8],
    failOffsetY: [-12, 12],
    // The row follows from where the drag took hold, so it does not jump by the activation distance.
    onActivate: (event) => {
      startX.set(x.get() - event.translationX);
    },
    onUpdate: (event) => {
      x.set(Math.max(-width, Math.min(width, startX.get() + event.translationX)));
    },
    onDeactivate: (event) => {
      const outcome = swipeOutcome({
        offset: x.get(),
        velocity: event.velocityX,
        width,
        leadingPanel,
        trailingPanel,
      });
      const to = outcome.kind === 'open' ? restingOffset(outcome.side) : 0;
      x.set(settle(to, event.velocityX));
      scheduleOnRN(release, outcome);
    },
  });

  const content = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  // The panels are as wide as the row and sit off-screen behind its edge; they only slide (a
  // transform, no layout per frame), so a long drag reveals more of the action it is about to run.
  const trailing = useAnimatedStyle(() => ({ transform: [{ translateX: width + x.get() }] }));
  const leading = useAnimatedStyle(() => ({ transform: [{ translateX: -width + x.get() }] }));

  const actions: SwipeRowActions = {
    accessibilityActions: enabled
      ? [
          { name: 'edit', label: editLabel },
          { name: 'archive', label: archiveLabel },
        ]
      : [],
    onAccessibilityAction: (event) => {
      if (event.nativeEvent.actionName === 'edit') onEdit();
      if (event.nativeEvent.actionName === 'archive') onArchive();
    },
  };

  const close = () => onOpenChange(null);
  const run = (action: () => void) => () => {
    close();
    action();
  };

  return (
    <View style={styles.clip} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <Animated.View
        style={[styles.panel, styles.leading, { width }, leading]}
        aria-hidden={open !== 'leading'}>
        <ActionButton
          icon={editIcon}
          label={editLabel}
          accessibilityLabel={`${editLabel} ${name}`}
          tone="accent"
          edge="end"
          onPress={run(onEdit)}
          testID={`${testID}-edit`}
        />
      </Animated.View>
      <Animated.View
        style={[styles.panel, styles.trailing, { width }, trailing]}
        aria-hidden={open !== 'trailing'}>
        <ActionButton
          icon={archiveIcon}
          label={archiveLabel}
          accessibilityLabel={`${archiveLabel} ${name}`}
          tone="danger"
          edge="start"
          onPress={run(onArchive)}
          testID={`${testID}-archive`}
        />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={content}>
          {typeof children === 'function' ? children(actions) : withActions(children, actions)}
          {open !== null && (
            <Pressable
              role="button"
              aria-label="Close"
              onPress={close}
              style={StyleSheet.absoluteFill}
              testID={`${testID}-close`}
            />
          )}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

type ActionProps = {
  icon: IconName;
  label: string;
  accessibilityLabel: string;
  tone: 'accent' | 'danger';
  /** The panel's edge next to the row, where the icon and label stay as the panel slides in. */
  edge: 'start' | 'end';
  onPress: () => void;
  testID: string;
};

function ActionButton({
  icon,
  label,
  accessibilityLabel,
  tone,
  edge,
  onPress,
  testID,
}: ActionProps) {
  const theme = useTheme();
  // Dark text on the light dark-mode red, white on the strong light-mode red (contrast >= 4.5).
  const scheme = useColorScheme();
  const ink = tone === 'danger' && scheme !== 'dark' ? theme.switchKnob : theme.onAccent;
  return (
    <Pressable
      role="button"
      aria-label={accessibilityLabel}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.grow,
        pressed && styles.pressed,
        edge === 'start' ? styles.alignStart : styles.alignEnd,
        { backgroundColor: tone === 'danger' ? theme.danger : theme.accent },
      ]}>
      <View style={styles.action}>
        <Icon name={icon} size={Layout.control.glyph} tintColor={ink} />
        <ThemedText type="footnote" style={{ color: ink }}>
          {label}
        </ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  panel: { position: 'absolute', top: 0, bottom: 0, flexDirection: 'row' },
  leading: { start: 0 },
  trailing: { end: 0 },
  action: {
    width: buttonWidth,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  grow: { flex: 1 },
  pressed: { opacity: 0.8 },
  alignStart: { alignItems: 'flex-start' },
  alignEnd: { alignItems: 'flex-end' },
});
