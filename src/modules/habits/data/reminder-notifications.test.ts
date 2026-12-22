import {
  cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync,
  scheduleNotificationAsync,
} from 'expo-notifications';

import { scheduleReminders } from './reminder-notifications';
import type { PlannedReminder } from '../domain/reminders';

type Stored = { identifier: string; content: { data: unknown } };
// Named with "mock" so the factory may use it: what the phone has scheduled.
const mockPhone: { scheduled: Stored[] } = { scheduled: [] };

// The native boundary: expo-notifications cannot load in Jest.
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(async () => mockPhone.scheduled),
  cancelScheduledNotificationAsync: jest.fn(async (id: string) => {
    mockPhone.scheduled = mockPhone.scheduled.filter((item) => item.identifier !== id);
  }),
  scheduleNotificationAsync: jest.fn(async (request: Stored) => {
    mockPhone.scheduled = [...mockPhone.scheduled, request];
  }),
}));

const reminder = (day: number, body = 'Run'): PlannedReminder => ({
  id: `2026-11-0${day}-morning`,
  at: new Date(2026, 10, day, 8, 0),
  title: 'Good morning',
  body,
});
const ids = () => mockPhone.scheduled.map((item) => item.identifier);

beforeEach(() => {
  jest.clearAllMocks();
  mockPhone.scheduled = [];
});

describe('scheduleReminders', () => {
  it('does nothing when the plan has not changed', async () => {
    await scheduleReminders([reminder(1), reminder(2)]);
    jest.clearAllMocks();
    await scheduleReminders([reminder(1), reminder(2)]);

    expect(getAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('replaces only the reminder that changed', async () => {
    await scheduleReminders([reminder(1), reminder(2), reminder(3)]);
    jest.clearAllMocks();
    await scheduleReminders([reminder(1, 'Read'), reminder(2), reminder(3)]);

    expect(cancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);
    expect(scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(ids().sort()).toEqual([reminder(1).id, reminder(2).id, reminder(3).id]);
  });

  it('moves a reminder whose moment changed, as after travelling to another time zone', async () => {
    await scheduleReminders([reminder(1)]);
    jest.clearAllMocks();
    await scheduleReminders([{ ...reminder(1), at: new Date(2026, 10, 1, 11, 0) }]);

    expect(scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(ids()).toEqual([reminder(1).id]);
  });

  it("leaves other apps' notifications alone and replaces reminders of an older version", async () => {
    mockPhone.scheduled = [
      { identifier: 'keep-receipt', content: { data: { kind: 'other' } } },
      { identifier: reminder(1).id, content: { data: { kind: 'habits-reminder' } } },
    ];
    await scheduleReminders([]);
    expect(ids()).toEqual(['keep-receipt']);
  });
});
