// The current set as a notification exists on Android only (live-workout.android.tsx); iOS would get
// a Live Activity here with the same two functions.
import type { Session } from '../domain/types';

export const showLiveWorkout = (_session: Session, _restUntil: number | null): void => undefined;
export const hideLiveWorkout = (): void => undefined;
export const onLiveTick =
  (_tick: () => void): (() => void) =>
  () =>
    undefined;
