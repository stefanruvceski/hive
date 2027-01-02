import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { showSnackbar } from '@/components/ui/snackbar';
import { useToday } from '@/hooks/use-today';
import { logAppError } from '@/lib/error-log';
import { onPiccoBoxChange } from '@/lib/picco-box';
import { ServiceError } from '@/lib/service-error';

import { syncsQuery, useRecentHealth } from './data/health-queries';
import { refreshHealth } from './data/keys';
import { hasNoticePermission, scheduleNotices, useNoticeTap } from './data/notice-notifications';
import { swapWithPicco } from './data/picco-sync';
import { useSyncHealth } from './data/sync';
import type { HealthData } from './domain/health-data';
import { planNotices } from './domain/notices';
import { cameText } from './domain/picco-letters';
import { widgetContent } from './domain/widget-content';
import { openCoach, openDay, openPlan } from './screens/links';
import { updateHomeWidgets } from './widgets/home-widgets';

/** Reading Health waits for the first screen, but not longer than this. */
const START_LIMIT_MS = 6000;
/** Coming back to the app asks the watch again, but not more often than this. */
const SYNC_EVERY_MS = 30 * 60_000;
/** Changes often come in a row; one plan is enough for all of them. */
const SETTLE_MS = 800;
const PICCO_SETTLE_MS = 3000;

/**
 * Renders nothing. A tapped reminder opens its screen right away. Once the first screen is drawn it
 * reads the connected services, and after every change plans the reminders and updates the widgets.
 */
export function HealthStartupSync() {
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
      {idle ? <PiccoSync /> : null}
    </>
  );
}

// Survives the component mounting again: one tap opens one screen, once.
let handled: string | null = null;

function NoticeTaps() {
  const tap = useNoticeTap();
  useEffect(() => {
    if (!tap || handled === tap.id) return;
    handled = tap.id;
    if (tap.to === 'day') openDay(tap.date);
    else if (tap.to === 'plan') openPlan(tap.date);
    else if (tap.to === 'coach')
      openCoach(tap.id.includes('coach-daily') ? 'day' : 'week', tap.date);
    else router.push({ pathname: '/health', params: { tab: tap.to } });
  }, [tap]);
  return null;
}

/**
 * The Picco's letters: on every return to the app, after a change in Health, and once a Picco is
 * connected. Without one it is a look into the Keystore.
 */
function PiccoSync() {
  const today = useToday();
  const { data } = useRecentHealth(today);
  const queryClient = useQueryClient();
  const isBusy = useRef(false);

  const swap = useEffectEvent(async () => {
    if (isBusy.current) return;
    isBusy.current = true;
    try {
      const came = await swapWithPicco(today);
      if (came.length === 0) return;
      await refreshHealth(queryClient);
      showSnackbar({ message: cameText(came) });
    } catch (error) {
      // Without a network, or while the server can't answer, the next return to the app asks again.
      if (error instanceof ServiceError && error.signIn) logAppError('health.picco', error);
    } finally {
      isBusy.current = false;
    }
  });

  useEffect(() => {
    const ask = () => void swap();
    const forget = onPiccoBoxChange(ask);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') ask();
    });
    return () => {
      forget();
      subscription.remove();
    };
  }, []);

  // Changes often come in a row, like the ticks of a workout: the letter goes after the last one.
  useEffect(() => {
    if (!data) return;
    const timer = setTimeout(() => void swap(), PICCO_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [data, today]);

  return null;
}

/** Whether Health is in use at all: an app nobody opened reminds of nothing and asks nobody. */
const inUse = (data: HealthData) =>
  data.startedOn !== null || data.weights.length > 0 || data.weekPlans.size > 0;

function Background() {
  const today = useToday();
  const { data } = useRecentHealth(today);
  const queryClient = useQueryClient();
  const sync = useSyncHealth();

  const syncIfOld = useEffectEvent(async () => {
    const times = Object.values(await queryClient.fetchQuery(syncsQuery()));
    // Nothing was ever read: either nothing is connected, or the first sync is started by hand.
    if (times.length === 0) return;
    const last = Math.max(...times.map((time) => Date.parse(time ?? '')));
    if (Date.now() - last > SYNC_EVERY_MS && !sync.isPending) sync.mutate();
  });

  useEffect(() => {
    const ask = () => {
      syncIfOld().catch((error: unknown) => logAppError('health.sync', error));
    };
    ask();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') ask();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!data) return;
    let cancelled = false;
    const renew = async () => {
      updateHomeWidgets(widgetContent(data, today));
      const notices = inUse(data) ? planNotices(data, new Date(), today) : [];
      if (notices.length > 0 && !(await hasNoticePermission())) return;
      if (!cancelled) await scheduleNotices(notices);
    };
    const timer = setTimeout(() => {
      renew().catch((error: unknown) => logAppError('health.reminders', error));
    }, SETTLE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [data, today]);

  return null;
}
