// The history's rows: what Hive sent and what it saw.
import { desc, eq, lt } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { newId } from '@/utils/ids';

import { feederLog } from './schema';

export type LogRow = typeof feederLog.$inferSelect;
export type LogResult = LogRow['result'];

const KEEP_DAYS = 366;

export function addLog(
  row: Pick<LogRow, 'kind' | 'result' | 'note'> &
    Partial<Pick<LogRow, 'portions' | 'planBefore' | 'planAfter' | 'oneDay'>>,
): string {
  const id = newId();
  const now = new Date();
  const db = getDb();
  db.insert(feederLog)
    .values({ id, at: now.toISOString(), ...row })
    .run();
  const oldest = new Date(now);
  oldest.setDate(oldest.getDate() - KEEP_DAYS);
  db.delete(feederLog).where(lt(feederLog.at, oldest.toISOString())).run();
  return id;
}

export const setLogResult = (id: string, result: LogResult): void => {
  getDb().update(feederLog).set({ result }).where(eq(feederLog.id, id)).run();
};

export const readLog = (): LogRow[] =>
  getDb().select().from(feederLog).orderBy(desc(feederLog.at)).all();

const newest = (kind: LogRow['kind']): LogRow | null =>
  getDb()
    .select()
    .from(feederLog)
    .where(eq(feederLog.kind, kind))
    .orderBy(desc(feederLog.at))
    .limit(1)
    .get() ?? null;

/** The newest change of the schedule, whatever became of it. */
export const lastPlanChange = () => newest('plan');
export const lastFeed = () => newest('feed');
