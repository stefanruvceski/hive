import { useSyncExternalStore } from 'react';

/**
 * What was just deleted, the last on top: deleting a second thing within the undo time must not
 * make the first one final. Lives outside React because the screen that deletes closes at once.
 */
export function undoStack<T>() {
  let items: readonly T[] = [];
  const listeners = new Set<() => void>();
  const set = (next: readonly T[]) => {
    items = next;
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const last = () => items.at(-1) ?? null;
  return {
    remember: (item: T | null) => set(item === null ? [] : [...items, item]),
    pop: () => set(items.slice(0, -1)),
    /** The one to offer next, or null. */
    useLast: () => useSyncExternalStore(subscribe, last, last),
  };
}
