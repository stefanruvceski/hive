// The only place in Health that puts reminders on the phone's clock (domain/notices.ts decides
// which and when).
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

import type { Notice } from '../domain/notices';

const channelId = 'health-reminders';
const kind = 'health-notice';

type NoticeData = { kind: typeof kind; key: string; to: Notice['to']; date: string };

const isNoticeData = (data: unknown): data is NoticeData =>
  typeof data === 'object' && data !== null && 'kind' in data && data.kind === kind;

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(channelId, {
    name: 'Training and recovery',
    importance: AndroidImportance.DEFAULT,
  });
}

export async function hasNoticePermission(): Promise<boolean> {
  return (await getPermissionsAsync()).granted;
}

/** Asks if it was never asked; false when the user said no. */
export async function requestNoticePermission(): Promise<boolean> {
  await ensureChannel();
  const current = await getPermissionsAsync();
  if (current.granted) return true;
  return current.canAskAgain ? (await requestPermissionsAsync()).granted : false;
}

const keyOf = (notice: Notice) =>
  `${notice.id}|${notice.at.getTime()}|${notice.title}|${notice.body}`;

// Syncs never overlap: each waits for the one before it.
let queue: Promise<void> = Promise.resolve();

/** Makes the phone hold exactly these reminders of Health; the other apps' are left alone. */
export function scheduleNotices(notices: readonly Notice[]): Promise<void> {
  queue = queue
    .catch(() => undefined)
    .then(async () => {
      const wanted = new Map(notices.map((notice) => [keyOf(notice), notice]));
      for (const { identifier, content } of await getAllScheduledNotificationsAsync()) {
        if (!isNoticeData(content.data)) continue;
        // Already there as it should be: nothing to do for it.
        if (!wanted.delete(content.data.key)) await cancelScheduledNotificationAsync(identifier);
      }
      if (wanted.size === 0) return;
      await ensureChannel();
      for (const [key, notice] of wanted) {
        const data: NoticeData = { kind, key, to: notice.to, date: notice.date };
        await scheduleNotificationAsync({
          identifier: notice.id,
          content: { title: notice.title, body: notice.body, data },
          trigger: { type: SchedulableTriggerInputTypes.DATE, date: notice.at, channelId },
        });
      }
    });
  return queue;
}

export type NoticeTap = { id: string; to: Notice['to']; date: string };

/** The latest tap on a reminder of Health, also the one that opened the app; a new value per tap. */
export function useNoticeTap(): NoticeTap | null {
  const response = useLastNotificationResponse();
  if (!response || response.actionIdentifier !== DEFAULT_ACTION_IDENTIFIER) return null;
  const { identifier, content } = response.notification.request;
  if (!isNoticeData(content.data)) return null;
  return {
    id: `${identifier}@${response.notification.date}`,
    to: content.data.to,
    date: content.data.date,
  };
}
