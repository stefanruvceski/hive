import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { AppState } from 'react-native';

import { useToday } from '@/hooks/use-today';
import { logAppError } from '@/lib/error-log';

import { syncsQuery, useHealthData } from './data/health-queries';
import { hasNoticePermission, scheduleNotices, useNoticeTap } from './data/notice-notifications';
import { useSyncHealth } from './data/sync';
import type { HealthData } from './domain/health-data';
import { planNotices } from './domain/notices';
import { widgetContent } from './domain/widget-content';
import { openCoach, openDay, openPlan } from './screens/links';
import { updateHomeWidgets } from './widgets/home-widgets';

/** Reading Health waits for the first screen, but not longer than this. */
const START_LIMIT_MS = 6000;
/** Coming back to the app asks the watch again, but not more often than this. */
const SYNC_EVERY_MS = 30 * 60_000;
/** Changes often come in a row; one plan is enough for all of them. */
const SETTLE_MS = 800;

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

/** Whether Health is in use at all: an app nobody opened reminds of nothing and asks nobody. */
const inUse = (data: HealthData) =>
  data.sessions.length + data.activities.length + data.weights.length > 0 ||
  data.weekPlans.size > 0;

function Background() {
  const today = useToday();
  const { data } = useHealthData();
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
