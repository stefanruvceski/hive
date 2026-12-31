// Keeps a list on the phone and the same list at BOOX in step. The newer text wins, a row deleted here
// stays deleted, and one that BOOX no longer has was deleted there. Pure; tested in lists-sync.test.ts.
import type { RemoteRow } from './boox';

/** What the two tables share; the rest of a row is up to the caller. */
export type LocalRow = {
  id: string;
  serverId: string | null;
  updatedAt: string;
  syncedAt: string | null;
  deleted: boolean;
};

/** Changed here since BOOX last had it. */
const isChanged = (row: LocalRow) => row.syncedAt !== row.updatedAt;

export type Merge<T extends LocalRow> = {
  /** Rows to store as BOOX has them; `id` is the row's own when it is known here. */
  take: { id: string | null; remote: RemoteRow }[];
  /** Ids of rows BOOX deleted, or that were deleted here before BOOX ever had them. */
  forget: string[];
  /** Still to be sent, from the rows as they are here. */
  remove: T[];
  add: T[];
  change: T[];
};

export function mergeLists<T extends LocalRow>(
  local: readonly T[],
  remote: readonly RemoteRow[],
): Merge<T> {
  const result: Merge<T> = { take: [], forget: [], remove: [], add: [], change: [] };
  const byServerId = new Map(remote.map((row) => [row.serverId, row]));
  // A row that was sent, but whose answer was lost: BOOX has it under Hive's id.
  const byOwnId = new Map(remote.flatMap((row) => (row.customId ? [[row.customId, row]] : [])));
  const matched = new Set<string>();

  for (const row of local) {
    const match = (row.serverId ? byServerId.get(row.serverId) : undefined) ?? byOwnId.get(row.id);
    if (match) matched.add(match.serverId);
    if (row.deleted) {
      if (match) result.remove.push({ ...row, serverId: match.serverId });
      else result.forget.push(row.id);
    } else if (!match) {
      if (row.serverId) result.forget.push(row.id);
      else result.add.push(row);
    } else if (isChanged(row) && row.updatedAt >= match.updatedAt) {
      result.change.push({ ...row, serverId: match.serverId });
    } else {
      result.take.push({ id: row.id, remote: match });
    }
  }
  for (const row of remote) {
    if (!matched.has(row.serverId)) result.take.push({ id: null, remote: row });
  }
  return result;
}

/** BOOX takes at most a hundred at a time. */
export function inBatches<T>(rows: readonly T[], size = 100): T[][] {
  const batches: T[][] = [];
  for (let at = 0; at < rows.length; at += size) batches.push(rows.slice(at, at + size));
  return batches;
}

/** How many letters fit on a line of the reader's lists. */
export const LONGEST_TITLE = 40;

/** Whole days from `today` to `date`: 0 today, negative once it has passed. */
export function daysUntil(date: string, today: string): number {
  const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
  return Math.round(day(date) - day(today));
}

export function countdownText(date: string, today: string): string {
  const days = daysUntil(date, today);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return days > 0 ? `In ${days} days` : `${-days} days ago`;
}
