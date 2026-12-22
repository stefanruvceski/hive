import { isUnlocked, unlock } from '@/hooks/use-app-lock';

/**
 * Whether to go on with something that reaches the locked apps' data past their screens (a backup,
 * a restore, deleting everything). Asks only when an app is locked and nobody has unlocked it yet.
 */
export async function askOwner(lockedApps: readonly string[], reason: string): Promise<boolean> {
  if (lockedApps.length === 0 || isUnlocked()) return true;
  return (await unlock(reason)) !== 'failed';
}
