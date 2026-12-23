import { act, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState } from 'react-native';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';

import { fetchIntervals } from './data/intervals-client';
import { hasNoticePermission, scheduleNotices, useNoticeTap } from './data/notice-notifications';
import { healthSyncs } from './data/schema';
import { exercise, session } from './domain/test-data';
import { renderHealth, storeSession } from './screens/testing';
import { HealthStartupSync } from './startup-sync';
import { updateHomeWidgets } from './widgets/home-widgets';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/secrets', () => ({ readSecret: jest.fn(async () => 'key') }));
jest.mock('./data/intervals-client');
jest.mock('./data/garmin-client');
jest.mock('./data/garmin-personal', () => ({ fetchIntensity: jest.fn(async () => []) }));
jest.mock('./data/health-connect');
jest.mock('./data/notice-notifications');
jest.mock('./widgets/home-widgets', () => ({ updateHomeWidgets: jest.fn() }));

const slow = { timeout: 4000 };
const syncedAt = (minutesAgo: number) =>
  getDb()
    .insert(healthSyncs)
    .values({
      source: 'intervals',
      syncedAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    })
    .run();

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
  jest.mocked(hasNoticePermission).mockResolvedValue(true);
  jest.mocked(useNoticeTap).mockReturnValue(null);
  jest.mocked(fetchIntervals).mockResolvedValue({
    activities: [],
    fromStrava: 0,
    wellness: [],
    weights: [],
    since: '2020-01-01',
  });
});

describe('HealthStartupSync', () => {
  it('asks nobody and reminds of nothing until Health is used', async () => {
    await renderHealth(<HealthStartupSync />);
    await waitFor(() => expect(scheduleNotices).toHaveBeenCalledWith([]), slow);
    expect(updateHomeWidgets).toHaveBeenCalled();
    expect(fetchIntervals).not.toHaveBeenCalled();
  });

  it('plans reminders once there is a workout', async () => {
    storeSession(session('2026-01-01', [exercise('kb-swing', [[16, 10]])]));
    await renderHealth(<HealthStartupSync />);
    await waitFor(
      () => expect(jest.mocked(scheduleNotices).mock.lastCall?.[0].length).toBeGreaterThan(5),
      slow,
    );
  });

  it('schedules nothing without permission', async () => {
    jest.mocked(hasNoticePermission).mockResolvedValue(false);
    storeSession(session('2026-01-01', [exercise('kb-swing', [[16, 10]])]));
    await renderHealth(<HealthStartupSync />);
    await waitFor(() => expect(hasNoticePermission).toHaveBeenCalled(), slow);
    expect(scheduleNotices).not.toHaveBeenCalled();
  });

  it('reads the watch when the last time was long ago, also on coming back', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    syncedAt(5);
    await renderHealth(<HealthStartupSync />);
    await waitFor(() => expect(updateHomeWidgets).toHaveBeenCalled(), slow);
    expect(fetchIntervals).not.toHaveBeenCalled();
    getDb().delete(healthSyncs).run();
    syncedAt(45);
    await act(async () => {
      for (const [, listener] of listen.mock.calls) listener('active');
    });
    await waitFor(() => expect(fetchIntervals).toHaveBeenCalledTimes(1), slow);
  });

  it.each([
    ['day', { pathname: '/health/day/[date]', params: { date: '2026-12-22' } }],
    ['plan', { pathname: '/health/plan', params: { week: '2026-12-22' } }],
    ['body', { pathname: '/health', params: { tab: 'body' } }],
    ['coach', { pathname: '/health/coach', params: { kind: 'week', date: '2026-12-22' } }],
  ] as const)('opens the %s a reminder is about, once', async (to, href) => {
    jest.mocked(useNoticeTap).mockReturnValue({ id: `tap-${to}`, to, date: '2026-12-22' });
    await renderHealth(<HealthStartupSync />);
    expect(router.push).toHaveBeenCalledWith(href);
    await renderHealth(<HealthStartupSync />);
    expect(router.push).toHaveBeenCalledTimes(1);
  });
});
