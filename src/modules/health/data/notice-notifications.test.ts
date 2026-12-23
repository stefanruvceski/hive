import {
  cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  useLastNotificationResponse,
} from 'expo-notifications';

import {
  hasNoticePermission,
  requestNoticePermission,
  scheduleNotices,
  useNoticeTap,
} from './notice-notifications';
import type { Notice } from '../domain/notices';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  DEFAULT_ACTION_IDENTIFIER: 'default',
  SchedulableTriggerInputTypes: { DATE: 'date' },
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationChannelAsync: jest.fn(async () => null),
  useLastNotificationResponse: jest.fn(),
}));

const notice = (id: string, title = id): Notice => ({
  id,
  kind: 'morning',
  at: new Date(2026, 11, 23, 6),
  title,
  body: 'b',
  to: 'day',
  date: '2026-12-23',
});
/** What the phone holds after `scheduleNotices` ran. */
const held = () =>
  jest.mocked(scheduleNotificationAsync).mock.calls.map(([request]) => ({
    identifier: request.identifier ?? '',
    content: request.content,
  }));

beforeEach(() => jest.clearAllMocks());

describe('scheduleNotices', () => {
  it('changes only what is different, and leaves the other apps alone', async () => {
    await scheduleNotices([notice('a'), notice('b')]);
    expect(scheduleNotificationAsync).toHaveBeenCalledTimes(2);
    const habits = { identifier: 'h', content: { data: { kind: 'habits-reminder' } } };
    jest.mocked(getAllScheduledNotificationsAsync).mockResolvedValue([...held(), habits] as never);
    jest.mocked(scheduleNotificationAsync).mockClear();
    await scheduleNotices([notice('a'), notice('b', 'new words'), notice('c')]);
    expect(jest.mocked(cancelScheduledNotificationAsync).mock.calls).toEqual([['b']]);
    expect(held().map((request) => request.identifier)).toEqual(['b', 'c']);
  });
});

describe('permission', () => {
  it('is asked for only when the phone still allows asking', async () => {
    jest.mocked(getPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: false } as never); // prettier-ignore
    expect(await hasNoticePermission()).toBe(false);
    expect(await requestNoticePermission()).toBe(false);
    expect(requestPermissionsAsync).not.toHaveBeenCalled();
    jest.mocked(getPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: true } as never); // prettier-ignore
    jest.mocked(requestPermissionsAsync).mockResolvedValue({ granted: true } as never);
    expect(await requestNoticePermission()).toBe(true);
  });
});

describe('useNoticeTap', () => {
  const tapped = (data: unknown) =>
    jest.mocked(useLastNotificationResponse).mockReturnValue({
      actionIdentifier: 'default',
      notification: { date: 5, request: { identifier: 'health-x', content: { data } } },
    } as never);

  it('hears only its own reminders', () => {
    tapped({ kind: 'habits-reminder' });
    expect(useNoticeTap()).toBeNull();
    tapped({ kind: 'health-notice', key: 'k', to: 'plan', date: '2026-12-28' });
    expect(useNoticeTap()).toEqual({ id: 'health-x@5', to: 'plan', date: '2026-12-28' });
    jest.mocked(useLastNotificationResponse).mockReturnValue(null);
    expect(useNoticeTap()).toBeNull();
  });
});
