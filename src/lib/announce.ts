// The only place that speaks to the screen reader directly.
import { AccessibilityInfo } from 'react-native';

/**
 * Has VoiceOver or TalkBack read `message` out, after what it is saying now. For news that appears
 * away from the focus (saved, failed): React Native has no live regions on iOS. Silent while no
 * screen reader is on, and never throws.
 */
export function announce(message: string): void {
  if (message.trim() === '') return;
  try {
    AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
  } catch {
    // Feedback is a nicety; the text is on the screen too.
  }
}
