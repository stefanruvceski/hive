// The only place in Wallet that talks to expo-notifications: permission, the Android channel and
// the planned "last day to return" reminders (domain/keep-reminders.ts decides what and when).
import {
  AndroidImportance,
  cancelScheduledNotificationAsync,
  DEFAULT_ACTION_IDENTIFIER,
  getAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  useLastNotificationResponse,
} from 'expo-notifications';
import { Platform } from 'react-native';

import {
  type KeepReminder,
  type KeepReminderData,
  reminderReceipt,
} from '../domain/keep-reminders';

const channelId = 'wallet-receipts';

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(channelId, {
    name: 'Receipt reminders',
    importance: AndroidImportance.DEFAULT,
  });
}

/** Asks for permission if it was never asked; false when notifications are off. */
export async function requestKeepPermission(): Promise<boolean> {
  await ensureChannel();
  const current = await getPermissionsAsync();
  if (current.granted) return true;
  return current.canAskAgain && (await requestPermissionsAsync()).granted;
}

// Syncs never overlap: each waits for the one before it.
let queue: Promise<void> = Promise.resolve();

/** Replaces every scheduled Wallet reminder with `planned`; other notifications are left alone. */
export function scheduleKeepReminders(planned: readonly KeepReminder[]): Promise<void> {
  queue = queue
    .catch(() => undefined)
    .then(async () => {
      for (const request of await getAllScheduledNotificationsAsync()) {
        if (reminderReceipt(request.content.data) !== null)
          await cancelScheduledNotificationAsync(request.identifier);
      }
      if (planned.length === 0 || !(await getPermissionsAsync()).granted) return;
      await ensureChannel();
      for (const { id, at, title, body, receiptId } of planned) {
        const data: KeepReminderData = { kind: 'wallet-keep', receiptId };
        await scheduleNotificationAsync({
          identifier: id,
          content: { title, body, data },
          trigger: { type: SchedulableTriggerInputTypes.DATE, date: at, channelId },
        });
      }
    });
  return queue;
}

/** The latest tap on a Wallet reminder (also the one that launched the app), or null. */
export function useKeepReminderTap(): { receiptId: string; key: string } | null {
  const response = useLastNotificationResponse();
  if (!response || response.actionIdentifier !== DEFAULT_ACTION_IDENTIFIER) return null;
  const { identifier, content } = response.notification.request;
  const receiptId = reminderReceipt(content.data);
  return receiptId === null
    ? null
    : { receiptId, key: `${identifier}@${response.notification.date}` };
}
