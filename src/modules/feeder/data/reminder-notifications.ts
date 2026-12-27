// The only place in the feeder module that puts reminders on the phone's clock
// (domain/reminders.ts decides which and when), or shows one at once.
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

import type { Notice } from '../domain/reminders';

const channelId = 'feeder-reminders';
const kind = 'feeder-notice';

type NoticeData = { kind: typeof kind; key: string };

const isNoticeData = (data: unknown): data is NoticeData =>
  typeof data === 'object' && data !== null && 'kind' in data && data.kind === kind;

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(channelId, {
    name: 'Pet feeder',
    importance: AndroidImportance.DEFAULT,
  });
}

export const hasNoticePermission = async (): Promise<boolean> =>
  (await getPermissionsAsync()).granted;

/** Asks if it was never asked; false when the user said no. */
export async function requestNoticePermission(): Promise<boolean> {
  await ensureChannel();
  const current = await getPermissionsAsync();
  if (current.granted) return true;
  return current.canAskAgain ? (await requestPermissionsAsync()).granted : false;
}

const keyOf = (notice: Notice) =>
  `${notice.id}|${notice.at.getTime()}|${notice.title}|${notice.body}`;

// Plans never overlap: each waits for the one before it.
let queue: Promise<void> = Promise.resolve();

/** Makes the phone hold exactly these reminders of the feeder; the other apps' are left alone. */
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
        const data: NoticeData = { kind, key };
        await scheduleNotificationAsync({
          identifier: notice.id,
          content: { title: notice.title, body: notice.body, data },
          trigger: { type: SchedulableTriggerInputTypes.DATE, date: notice.at, channelId },
        });
      }
    });
  return queue;
}

/** Shows one now. Without permission nothing happens. */
export async function showNotice(notice: Omit<Notice, 'at'>): Promise<void> {
  if (!(await hasNoticePermission())) return;
  await ensureChannel();
  const data: NoticeData = { kind, key: notice.id };
  await scheduleNotificationAsync({
    identifier: notice.id,
    content: { title: notice.title, body: notice.body, data },
    trigger: Platform.OS === 'android' ? { channelId } : null,
  });
}

/** The latest tap on one of the feeder's reminders, also the one that opened the app. */
export function useNoticeTap(): string | null {
  const response = useLastNotificationResponse();
  if (!response || response.actionIdentifier !== DEFAULT_ACTION_IDENTIFIER) return null;
  const { identifier, content } = response.notification.request;
  return isNoticeData(content.data) ? `${identifier}@${response.notification.date}` : null;
}
