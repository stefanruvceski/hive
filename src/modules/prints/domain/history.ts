/** What was, what is, and what was undone. */
export type History<T> = { past: readonly T[]; present: T; future: readonly T[] };

/** Plenty for one sheet, and each step is small: photos are not in it. */
const MAX_STEPS = 100;

export const startHistory = <T>(present: T): History<T> => ({ past: [], present, future: [] });

/**
 * `joined`: goes on with the step before (one slide of a slider is one step, not a hundred).
 */
export function changed<T>(history: History<T>, next: T, joined = false): History<T> {
  if (next === history.present) return history;
  const past = joined ? history.past : [...history.past, history.present].slice(-MAX_STEPS);
  return { past, present: next, future: [] };
}

export function undone<T>({ past, present, future }: History<T>): History<T> {
  const before = past.at(-1);
  if (before === undefined) return { past, present, future };
  return { past: past.slice(0, -1), present: before, future: [present, ...future] };
}

export function redone<T>({ past, present, future }: History<T>): History<T> {
  const [next, ...rest] = future;
  if (next === undefined) return { past, present, future };
  return { past: [...past, present], present: next, future: rest };
}
