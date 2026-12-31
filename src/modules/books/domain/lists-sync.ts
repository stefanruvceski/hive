// Keeps a list on the phone and the same list at BOOX in step. No clocks are compared: a phone's time and
// a server's differ. Instead each row remembers what BOOX had at the last sync (`sent`), which tells who
// changed what since. When both did, the phone wins: that is where the user typed it. Pure; tested in
// lists-sync.test.ts.
import type { Line, RemoteRow } from './boox';

export type LocalRow = Line & {
  id: string;
  serverId: string | null;
  /** `lineKey` of what BOOX had at the last sync; null for a row it has never had. */
  sent: string | null;
  /** Deleted here, and BOOX does not know yet. */
  deleted: boolean;
};

/** Everything a line says, as one text to compare and to store. */
export const lineKey = ({ title, done, date }: Line): string => JSON.stringify([title, done, date]);

/** Whether BOOX still has to hear something about this row. */
export const isUnsent = (row: LocalRow): boolean => row.deleted || row.sent !== lineKey(row);

export type Merge<T extends LocalRow> = {
  /** Rows to store as BOOX has them; `id` is the row's own when it is known here. */
  take: { id: string | null; remote: RemoteRow & { line: Line } }[];
  /** Ids of rows BOOX deleted, or that were deleted here before BOOX ever had them. */
  forget: string[];
  /** Still to be sent, from the rows as they are here. */
  remove: T[];
  add: T[];
  change: T[];
};

const nameOf = ({ title, date }: Line) => JSON.stringify([title, date]);

/**
 * Which row at BOOX each local one is: by BOOX's id, by Hive's own (it was sent and the answer was
 * lost), or, for a row BOOX never had, by its text. The last one keeps a list from doubling when the
 * account it came from is connected again.
 */
function pair<T extends LocalRow>(local: readonly T[], remote: readonly RemoteRow[]) {
  const byServerId = new Map(remote.map((row) => [row.serverId, row]));
  const byOwnId = new Map(remote.flatMap((row) => (row.customId ? [[row.customId, row]] : [])));
  const pairs = new Map<string, RemoteRow>();
  const free = new Set(remote);
  for (const row of local) {
    const match = (row.serverId ? byServerId.get(row.serverId) : undefined) ?? byOwnId.get(row.id);
    if (!match || !free.delete(match)) continue;
    pairs.set(row.id, match);
  }
  const byName = new Map([...free].flatMap((row) => (row.line ? [[nameOf(row.line), row]] : [])));
  for (const row of local) {
    if (pairs.has(row.id) || row.serverId || row.deleted) continue;
    const match = byName.get(nameOf(row));
    if (match && free.delete(match)) pairs.set(row.id, match);
  }
  return { pairs, free };
}

export function mergeLists<T extends LocalRow>(
  local: readonly T[],
  remote: readonly RemoteRow[],
): Merge<T> {
  const result: Merge<T> = { take: [], forget: [], remove: [], add: [], change: [] };
  const { pairs, free } = pair(local, remote);
  for (const row of local) {
    const match = pairs.get(row.id);
    const changedHere = row.sent !== lineKey(row);
    if (!match) {
      // Changed here and deleted there: what the user typed last on this phone stays.
      const isGone = row.deleted || (row.serverId !== null && !changedHere);
      if (isGone) result.forget.push(row.id);
      else result.add.push(row);
      continue;
    }
    const { serverId, line } = match;
    if (row.deleted) {
      result.remove.push({ ...row, serverId });
    } else if (line && lineKey(line) === lineKey(row)) {
      // Only its id or what it was is news.
      if (changedHere || row.serverId !== serverId) {
        result.take.push({ id: row.id, remote: { ...match, line } });
      }
    } else if (changedHere) {
      result.change.push({ ...row, serverId });
    } else if (line) {
      result.take.push({ id: row.id, remote: { ...match, line } });
    }
    // A row there that Hive can't read is left as it is here.
  }
  for (const row of free) {
    const { line } = row;
    if (line) result.take.push({ id: null, remote: { ...row, line } });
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
