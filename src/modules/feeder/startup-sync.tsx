import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { AppState } from 'react-native';

import { showSnackbar } from '@/components/ui/snackbar';
import { useToday } from '@/hooks/use-today';
import { setBackgroundTask } from '@/lib/background-task';
import { logAppError } from '@/lib/error-log';

import { refreshLocal } from './data/keys';
import { useOverrides, usePutBackOver } from './data/plan-queries';
import { useNoticeTap } from './data/reminder-notifications';
import { renewOutside } from './data/renew';
import { useFeederSettings } from './data/settings-queries';
import { readFeeder, storedStatus } from './data/status';
import { useFeederLog, useFeederStatus } from './data/status-queries';
import { lostText, overrideTime } from './domain/overrides';

/** Waiting for the first screen, but not longer than this. */
const START_LIMIT_MS = 6000;
/** Home shows what was read last; older than this it is read again. */
const READ_AFTER_MS = 15 * 60_000;
/** Changes often come in a row; one plan is enough for all of them. */
const SETTLE_MS = 800;

/**
 * Renders nothing. Once the first screen is drawn, and on coming back to the app, it puts back what
 * was changed for one day, reads the feeder when the last answer is old, plans the reminders and
 * tells the widgets. The same work without Hive on the screen is in `data/background-check.ts`.
 * Without a connected feeder it does nothing and asks nobody.
 */
export function FeederStartupSync() {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    // Jest has no idle callbacks.
    if (typeof requestIdleCallback !== 'function') {
      const timer = setTimeout(() => setIdle(true), 0);
      return () => clearTimeout(timer);
    }
    const handle = requestIdleCallback(() => setIdle(true), { timeout: START_LIMIT_MS });
    return () => cancelIdleCallback(handle);
  }, []);
  return (
    <>
      <NoticeTaps />
      {idle ? <Background /> : null}
    </>
  );
}

// Survives the component mounting again: one tap opens one screen, once.
let handled: string | null = null;

function NoticeTaps() {
  const tap = useNoticeTap();
  useEffect(() => {
    if (!tap || handled === tap) return;
    handled = tap;
    router.push('/feeder');
  }, [tap]);
  return null;
}

const readIfOld = async () => {
  const status = storedStatus();
  if (!status || status.signIn) return;
  if (Date.now() - Date.parse(status.readAt) > READ_AFTER_MS) await readFeeder();
};

function Background() {
  const queryClient = useQueryClient();
  const { mutate: putBack } = usePutBackOver();
  const { mutate: read } = useMutation({
    networkMode: 'always',
    mutationFn: readIfOld,
    onSettled: () => refreshLocal(queryClient),
  });
  // Null: no feeder is connected, and nothing may remind of one.
  const known = useFeederStatus().data;
  const settings = useFeederSettings().data;
  const overrides = useOverrides().data;
  const log = useFeederLog().data;
  // A new day has other meals.
  const today = useToday();

  const wake = useEffectEvent(() => {
    const status = storedStatus();
    if (!status || status.signIn) return;
    putBack(undefined, {
      onSuccess: ({ restored, lost }) => {
        if (lost.length > 0) {
          showSnackbar({ message: lostText(lost), tone: 'error' });
        } else if (restored.length > 0) {
          showSnackbar({
            message: `The ${restored.map(overrideTime).join(', ')} meal is back to normal.`,
          });
        }
      },
      // Offline: it is tried again the next time, and the schedule still says what is changed.
      onSettled: () => read(),
    });
  });

  useEffect(() => {
    const start = () => {
      try {
        wake();
      } catch (error) {
        logAppError('feeder.sync', error);
      }
    };
    start();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') start();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (known === undefined || !settings || !overrides || !log) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      renewOutside({ known, settings, overrides, log }, () => !cancelled).catch((error: unknown) =>
        logAppError('feeder.reminders', error),
      );
    }, SETTLE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [known, settings, overrides, log, today]);

  // Android keeps the job until it is told otherwise, also when Hive is closed.
  const checks =
    known === undefined || !settings
      ? null
      : known !== null && !known.signIn && settings.backgroundChecks;
  useEffect(() => {
    if (checks === null) return;
    setBackgroundTask(checks).catch((error: unknown) => logAppError('feeder.background', error));
  }, [checks]);

  return null;
}
