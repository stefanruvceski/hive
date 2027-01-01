import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { usePreventRemove } from 'expo-router';
import { type Dispatch, type SetStateAction, useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { type Game, tick, tickAt } from '../../domain/bomb';

/** How often the clock is looked at: the fastest tick is three a second. */
const LOOK = 100;

/**
 * The time of a running bomb. It is read from the phone's clock every tenth of a second and kept only
 * when it shows something new (another tick, the end of the bomb's calm), so a lock or a call changes
 * nothing: the game ends when its time is up, not when enough looks have passed. `setNow` is for the
 * moment a bomb starts: its clock is right from the first picture.
 */
export function useBombClock(
  game: Game | null,
  setGame: Dispatch<SetStateAction<Game | null>>,
): [number, (now: number) => void] {
  const [now, setNow] = useState(() => Date.now());
  const isPlaying = game?.outcome === 'playing';
  const endsAt = game?.endsAt ?? 0;
  const calmUntil = game?.calmUntil ?? 0;
  useEffect(() => {
    if (!isPlaying) return;
    const look = () => {
      const at = Date.now();
      setNow((before) =>
        tickAt(endsAt - before) === tickAt(endsAt - at) && before < calmUntil === at < calmUntil
          ? before
          : at,
      );
      setGame((before) => (before ? tick(before, at) : before));
    };
    const timer = setInterval(look, LOOK);
    return () => clearInterval(timer);
  }, [isPlaying, endsAt, calmUntil, setGame]);
  return [now, setNow];
}

/** The screen stays on while a bomb ticks: nobody touches it for a minute, and everybody looks at it. */
export function useAwake(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    activateKeepAwakeAsync('books-bomb').catch(() => undefined);
    return () => {
      deactivateKeepAwake('books-bomb').catch(() => undefined);
    };
  }, [active]);
}

/** Asks before a ticking bomb is left by Back, a swipe or the hardware back button. */
export function useConfirmLeave(active: boolean): void {
  const [leaving, setLeaving] = useState(false);
  // The blocked navigation is let go with `repeat`, as in `useConfirmDiscard`.
  usePreventRemove(active && !leaving, ({ repeat }) => {
    Alert.alert('Leave the bomb?', 'It is still ticking, and this game will be gone.', [
      { text: 'Stay', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]);
  });
}
