import { getPermissionsAsync } from 'expo-notifications';

import { scheduleKeepReminders } from './keep-notifications';
import { planKeepReminders } from '../domain/keep-reminders';

type Stored = { identifier: string; content: { data: unknown } };
// Named with "mock" so the factory may use it: what the phone has scheduled.
const mockPhone: { scheduled: Stored[] } = { scheduled: [] };

// The native boundary: expo-notifications cannot load in Jest.
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getAllScheduledNotificationsAsync: jest.fn(async () => mockPhone.scheduled),
  cancelScheduledNotificationAsync: jest.fn(async (id: string) => {
    mockPhone.scheduled = mockPhone.scheduled.filter((item) => item.identifier !== id);
  }),
  scheduleNotificationAsync: jest.fn(async (request: Stored) => {
    mockPhone.scheduled = [...mockPhone.scheduled, request];
  }),
}));

const habits = { identifier: 'habits', content: { data: { kind: 'habits-reminder' } } };
const plan = (id: string) =>
  planKeepReminders([{ id, name: 'Gigatron', keepUntil: '2026-12-30' }], new Date(2026, 11, 22));
const ids = () => mockPhone.scheduled.map((item) => item.identifier);

beforeEach(() => {
  mockPhone.scheduled = [habits];
});

describe('scheduleKeepReminders', () => {
  it("replaces Wallet's own reminders and leaves other apps' alone", async () => {
    await scheduleKeepReminders(plan('a'));
    await scheduleKeepReminders(plan('b'));
    expect(ids()).toEqual(['habits', 'wallet-keep-b']);

    await scheduleKeepReminders([]);
    expect(ids()).toEqual(['habits']);
  });

  it('schedules nothing without permission', async () => {
    jest.mocked(getPermissionsAsync).mockResolvedValueOnce({ granted: false } as never);
    await scheduleKeepReminders(plan('a'));
    expect(ids()).toEqual(['habits']);
  });
});
