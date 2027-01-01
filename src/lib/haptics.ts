// The only place that talks to expo-haptics. Feedback is a nicety: it never throws and never waits.
import {
  ImpactFeedbackStyle,
  impactAsync,
  notificationAsync,
  NotificationFeedbackType,
  selectionAsync,
} from 'expo-haptics';

/** A light tap, e.g. when something is ticked off. */
export function tapHaptic() {
  impactAsync(ImpactFeedbackStyle.Light).catch(() => {});
}

/** The small tick of picking something up. */
export function liftHaptic() {
  selectionAsync().catch(() => {});
}

/** Something is over or reached: the rest between two sets, a whole workout. */
export function doneHaptic() {
  notificationAsync(NotificationFeedbackType.Success).catch(() => {});
}

/** Something went wrong for good: the photo that loses a game. */
export function failHaptic() {
  notificationAsync(NotificationFeedbackType.Error).catch(() => {});
}
