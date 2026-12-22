// The only place that talks to expo-notifications: permission, the Android channel, and
// scheduling the planned reminders (domain/reminders.ts decides what and when).
import {
  AndroidImportance,
  cancelScheduledNotificationAsync,
  DEFAULT_ACTION_IDENTIFIER,
  getAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  SchedulableTriggerInputTypes,
  setNotificationChannelAsync,
  setNotificationHandler,
  useLastNotificationResponse,
} from 'expo-notifications';
import { Platform } from 'react-native';

import {
  isReminderData,
  type PlannedReminder,
  reminderChanges,
  reminderData,
  reminderKey,
} from '../domain/reminders';

const channelId = 'habit-reminders';

// A reminder that arrives while Hive is open still shows as a banner.
setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** Android 8+ needs a channel before anything is shown (and before Android 13 asks permission). */
async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(channelId, {
    name: 'Habit reminders',
    importance: AndroidImportance.DEFAULT,
  });
}

export async function hasReminderPermission(): Promise<boolean> {
  return (await getPermissionsAsync()).granted;
}

/** Asks for permission if it was never asked; false when the user declines. */
export async function requestReminderPermission(): Promise<boolean> {
  await ensureChannel();
  const current = await getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await requestPermissionsAsync()).granted;
}

// Syncs never overlap: each waits for the one before it.
let queue: Promise<void> = Promise.resolve();

/** What a scheduled reminder was planned as; null for one from before that was kept with it. */
const scheduledKey = (data: unknown): string | null =>
  typeof data === 'object' && data !== null && 'key' in data && typeof data.key === 'string'
    ? data.key
    : null;

/**
 * Makes the phone hold exactly `planned`, leaving what is already scheduled as it should be (and
 * every other notification) alone: after a tick usually one reminder changes, not two weeks of them.
 */
export function scheduleReminders(planned: readonly PlannedReminder[]): Promise<void> {
  queue = queue
    .catch(() => undefined)
    .then(async () => {
      const scheduled = (await getAllScheduledNotificationsAsync())
        .filter((request) => isReminderData(request.content.data))
        .map((request) => ({
          id: request.identifier,
          key: scheduledKey(request.content.data),
        }));
      const { cancel, schedule } = reminderChanges(scheduled, planned);
      for (const id of cancel) await cancelScheduledNotificationAsync(id);
      if (schedule.length === 0) return;
      await ensureChannel();
      for (const reminder of schedule) {
        const { id, at, title, body } = reminder;
        await scheduleNotificationAsync({
          identifier: id,
          content: { title, body, data: { ...reminderData, key: reminderKey(reminder) } },
          trigger: { type: SchedulableTriggerInputTypes.DATE, date: at, channelId },
        });
      }
    });
  return queue;
}

/**
 * Identifies the latest tap on a Habits reminder (also the one that launched the app), or null.
 * A new tap gives a new value, so the caller can act once per tap.
 */
export function useReminderTap(): string | null {
  const response = useLastNotificationResponse();
  if (!response || response.actionIdentifier !== DEFAULT_ACTION_IDENTIFIER) return null;
  const { identifier, content } = response.notification.request;
  if (!isReminderData(content.data)) return null;
  return `${identifier}@${response.notification.date}`;
}
