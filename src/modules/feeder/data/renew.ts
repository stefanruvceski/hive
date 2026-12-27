// What the user sees of the feeder outside Hive: the widgets and the planned reminders.
import type { LogRow } from './log';
import { hasNoticePermission, scheduleNotices } from './reminder-notifications';
import type { FeederStatus } from './status';
import { dayOrderOf } from '../domain/day-order';
import { byHandSince } from '../domain/history';
import type { Override } from '../domain/overrides';
import { planNotices } from '../domain/reminders';
import type { Settings } from '../domain/settings';
import { feederWidgets } from '../domain/widget-content';
import { updateHomeWidgets } from '../widgets/home-widgets';

type Now = {
  /** Null: no feeder is connected, and nothing may remind of one. */
  known: FeederStatus | null;
  settings: Settings;
  overrides: readonly Override[];
  log: readonly LogRow[];
};

/** Brings both up to date. `isCurrent` says whether something newer has not overtaken it. */
export async function renewOutside(
  { known, settings, overrides, log }: Now,
  isCurrent: () => boolean = () => true,
): Promise<void> {
  const now = new Date();
  updateHomeWidgets(feederWidgets(known, settings, dayOrderOf(known?.productId ?? ''), now));
  const byHand = byHandSince(log, settings.refill?.filledOn ?? '9999');
  const notices = planNotices({ known, settings, overrides, byHand, now });
  if (notices.length > 0 && !(await hasNoticePermission())) return;
  if (isCurrent()) await scheduleNotices(notices);
}
