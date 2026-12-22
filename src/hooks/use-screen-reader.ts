import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

// One subscription for the whole app, started by the first component that asks.
let enabled = false;
let started = false;
const listeners = new Set<() => void>();

function update(next: boolean) {
  if (next === enabled) return;
  enabled = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    AccessibilityInfo.isScreenReaderEnabled()
      .then(update)
      .catch((error: unknown) => console.warn('screen-reader: could not read the setting', error));
    AccessibilityInfo.addEventListener('screenReaderChanged', update);
  }
  return () => {
    listeners.delete(listener);
  };
}

const read = () => enabled;

/**
 * Whether VoiceOver or TalkBack is on. For content that would vanish by itself: a bar with an
 * Undo stays up, because reaching it by swiping takes longer than its timer.
 */
export function useScreenReader(): boolean {
  return useSyncExternalStore(subscribe, read, read);
}
