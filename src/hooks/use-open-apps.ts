import { useAppLock } from '@/hooks/use-app-lock';
import { useAppSettings } from '@/hooks/use-app-settings';
import { useHomeLayout } from '@/hooks/use-home-layout';

/**
 * Which of `apps` a screen across apps may read: not those hidden from Home, and a locked one
 * only once the user unlocked it. `ready` is false until it is known which ones are locked.
 */
export function useOpenApps<App extends { id: string; lockable?: boolean }>(apps: readonly App[]) {
  const layout = useHomeLayout();
  const settings = useAppSettings();
  const lock = useAppLock();

  const hidden = new Set(layout.data?.apps.filter((app) => app.hidden).map((app) => app.moduleId));
  const shown = apps.filter((app) => !hidden.has(app.id));
  const lockedApps = settings.data?.lockedApps ?? [];
  const shut = shown.filter(
    (app) => app.lockable === true && lockedApps.includes(app.id) && (lock.locked || lock.covered),
  );
  return {
    open: shown.filter((app) => !shut.includes(app)),
    shut,
    ready: settings.data !== undefined && layout.data !== undefined,
  };
}
