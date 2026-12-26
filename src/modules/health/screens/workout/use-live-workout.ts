import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useId } from 'react';

import { hideLiveWorkout, onLiveTick, showLiveWorkout } from '../../data/live-workout';
import type { Session } from '../../domain/types';

/** The workout screens that are open, the newest last. */
const open: string[] = [];

type Live = {
  session: Session;
  /** When the rest ends, in ms. */
  restUntil: number | null;
  /** Whether the lock screen shows it. */
  shown: boolean;
  /** "Set done" on the lock screen; gives back what to show there now. */
  onTick: () => { session: Session; restUntil: number | null } | null;
};

/**
 * Keeps the screen on during a workout and shows it on the lock screen. The same workout can be open
 * twice (from the widget, or from an exercise opened in it): closing the upper one must not let the
 * phone go dark or take the notification away from the lower one, and one press is one set.
 */
export function useLiveWorkout({ session, restUntil, shown, onTick }: Live) {
  const id = useId();
  const focused = useIsFocused();
  const tick = useEffectEvent(() => {
    if (open.at(-1) !== id) return;
    const next = onTick();
    // At once: behind a locked screen Android stops the timers, and with them the news of a change
    // that would draw this screen again.
    if (next && shown) showLiveWorkout(next.session, next.restUntil);
  });

  useEffect(() => {
    const tag = `health-workout-${id}`;
    open.push(id);
    activateKeepAwakeAsync(tag).catch(() => undefined);
    const stop = onLiveTick(() => tick());
    return () => {
      open.splice(open.indexOf(id), 1);
      deactivateKeepAwake(tag).catch(() => undefined);
      stop();
      // The one under it shows itself again when it comes to the front.
      if (open.length === 0) hideLiveWorkout();
    };
  }, [id]);

  useEffect(() => {
    // Also when this screen comes back to the front: the one over it may have shown another workout.
    if (shown) showLiveWorkout(session, restUntil);
  }, [session, restUntil, shown, focused]);
}
