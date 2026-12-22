import { authenticateAsync, getEnrolledLevelAsync, SecurityLevel } from 'expo-local-authentication';
import { useSyncExternalStore } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { logAppError } from '@/lib/error-log';
import { staysUnlocked } from '@/utils/app-lock';

export type AppLockState = {
  /** The user has not proved who they are since Hive was started or left for a while. */
  locked: boolean;
  /** Hive is not in front (the app switcher shows it): private screens hide. */
  covered: boolean;
};

// One lock for the whole app: whoever opened Money can open Wallet too. Kept outside React, so it
// outlives every screen and starts locked with the app.
let state: AppLockState = { locked: true, covered: false };
let leftAt: number | null = null;
/** The system's own prompt takes Hive out of front as well; that must not lock it again. */
let asking = false;
const listeners = new Set<() => void>();

function set(next: AppLockState) {
  if (next.locked === state.locked && next.covered === state.covered) return;
  state = next;
  for (const listener of listeners) listener();
}

function onAppState(next: AppStateStatus) {
  if (next === 'active') {
    const locked = state.locked || (leftAt !== null && !staysUnlocked(leftAt, Date.now()));
    leftAt = null;
    set({ locked, covered: false });
    return;
  }
  if (asking) return;
  if (next === 'background') leftAt = Date.now();
  set({ ...state, covered: true });
}

let watching: { remove: () => void } | null = null;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  watching ??= AppState.addEventListener('change', onAppState);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    watching?.remove();
    watching = null;
  };
};
const read = () => state;

export function useAppLock(): AppLockState {
  return useSyncExternalStore(subscribe, read, read);
}

/** Whether the locked apps are open right now. */
export const isUnlocked = () => !state.locked;

/** `none`: the phone itself has no passcode, so there is nothing to ask for. */
export type AuthResult = 'ok' | 'failed' | 'none';

/** Asks for the phone's biometrics, or its passcode. Never throws; one prompt at a time. */
export async function authenticate(reason: string): Promise<AuthResult> {
  if (asking) return 'failed';
  asking = true;
  try {
    const result = await authenticateAsync({ promptMessage: reason });
    if (result.success) return 'ok';
    return (await getEnrolledLevelAsync()) === SecurityLevel.NONE ? 'none' : 'failed';
  } catch (error) {
    logAppError('app lock', error);
    return 'failed';
  } finally {
    asking = false;
    leftAt = null;
  }
}

/**
 * Opens the locked apps after a successful prompt. Also when the phone no longer has a passcode:
 * whoever removed it knew it, and the data must not stay shut in for good.
 */
export async function unlock(reason: string): Promise<AuthResult> {
  const result = await authenticate(reason);
  if (result !== 'failed') set({ ...state, locked: false });
  return result;
}

/** Back to the state Hive starts in (tests). */
export function resetAppLock() {
  leftAt = null;
  asking = false;
  set({ locked: true, covered: false });
}
