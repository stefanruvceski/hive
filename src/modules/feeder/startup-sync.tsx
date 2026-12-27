import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { AppState } from 'react-native';

import { showSnackbar } from '@/components/ui/snackbar';
import { useToday } from '@/hooks/use-today';
import { logAppError } from '@/lib/error-log';

import { refreshLocal } from './data/keys';
import { useOverrides, usePutBackOver } from './data/plan-queries';
import { hasNoticePermission, scheduleNotices, useNoticeTap } from './data/reminder-notifications';
import { useFeederSettings } from './data/settings-queries';
import { readFeeder, storedStatus } from './data/status';
import { useFeederLog, useFeederStatus } from './data/status-queries';
import { dayOrderOf } from './domain/day-order';
import { byHandSince } from './domain/history';
import { overrideTime } from './domain/overrides';
import { planNotices } from './domain/reminders';
import { feederWidgets } from './domain/widget-content';
import { updateHomeWidgets } from './widgets/home-widgets';

/** Waiting for the first screen, but not longer than this. */
const START_LIMIT_MS = 6000;
/** Home shows what was read last; older than this it is read again. */
const READ_AFTER_MS = 15 * 60_000;
/** Changes often come in a row; one plan is enough for all of them. */
const SETTLE_MS = 800;

/**
 * Renders nothing. Once the first screen is drawn, and on coming back to the app, it puts back what
 * was changed for one day, reads the feeder when the last answer is old, plans the reminders and
 * tells the widgets.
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
          showSnackbar({
            message: `The ${lost.map(overrideTime).join(', ')} meal was changed elsewhere, so Hive left it as it is. Look at the schedule.`,
            tone: 'error',
          });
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
    const renew = async () => {
      const order = dayOrderOf(known?.productId ?? '');
      updateHomeWidgets(feederWidgets(known, settings, order, new Date()));
      const byHand = byHandSince(log, settings.refill?.filledOn ?? '9999');
      const notices = planNotices({
        known,
        settings,
        overrides,
        byHand,
        now: new Date(),
      });
      if (notices.length > 0 && !(await hasNoticePermission())) return;
      if (!cancelled) await scheduleNotices(notices);
    };
    const timer = setTimeout(() => {
      renew().catch((error: unknown) => logAppError('feeder.reminders', error));
    }, SETTLE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [known, settings, overrides, log, today]);

  return null;
}
