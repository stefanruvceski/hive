// When a print was made, for the list and its details. Pure.
import { toIsoDate } from '@/utils/format-date';
import { formatTime } from '@/utils/time';

import type { JobStatus } from '../data/schema';

/** A stored moment (UTC) as the phone's own day and time, in the form `useFormatDate` reads. */
export function localStamp(moment: string | number): string {
  const date = new Date(moment);
  if (Number.isNaN(date.getTime())) return String(moment);
  return `${toIsoDate(date)}T${formatTime(date.getHours(), date.getMinutes())}`;
}

/** Minutes: slower than any print, a copy at a time. */
const SLOWEST_COPY = 2;
const SLOWEST_START = 3;

/** No print takes longer than this, unless the printer waits for something. */
export const longestMs = (copies: number): number =>
  (copies * SLOWEST_COPY + SLOWEST_START) * 60_000;

/**
 * "2 min". Null when it did not come out, or took longer than a print can: `finishedAt` is when Hive
 * heard of the end, which is much later when Hive was closed in between.
 */
export function tookText(job: {
  status: JobStatus;
  copies: number;
  createdAt: string;
  finishedAt: string | null;
}): string | null {
  if (job.status !== 'completed' || job.finishedAt === null) return null;
  const took = Date.parse(job.finishedAt) - Date.parse(job.createdAt);
  if (!(took >= 0 && took <= longestMs(job.copies))) return null;
  return `${Math.max(1, Math.round(took / 60_000))} min`;
}
