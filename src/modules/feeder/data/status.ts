// Asking the feeder and keeping its last answer in the database, for Home and for a phone without a
// connection.
import { eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';

import { addLog, lastFeed, setLogResult } from './log';
import { feederStatus } from './schema';
import { fetchFeeder, TuyaError } from './tuya-client';
import { readPlan } from '../domain/meal-plan';
import { portionsLabel } from '../domain/meals';

export type FeederStatus = typeof feederStatus.$inferSelect;

const ONLY = 1;

/** The last answer; null when no feeder is connected or it was never read. */
export const storedStatus = (): FeederStatus | null =>
  getDb().select().from(feederStatus).where(eq(feederStatus.id, ONLY)).get() ?? null;

export const forgetStatus = (): void => {
  getDb().delete(feederStatus).run();
};

/** A report this soon after a feeding of the same amount is about that feeding. */
const OWN_FEED_MS = 2 * 60_000;

function noteReport(portions: number): void {
  const feed = lastFeed();
  const own =
    feed !== null &&
    feed.result !== 'failed' &&
    feed.portions === portions &&
    Date.now() - Date.parse(feed.at) < OWN_FEED_MS;
  if (own) setLogResult(feed.id, 'reported');
  else {
    addLog({
      kind: 'report',
      result: 'reported',
      portions,
      note: `The feeder reported ${portionsLabel(portions)}`,
    });
  }
}

/** Asks the feeder now. */
export async function readFeeder(): Promise<FeederStatus> {
  let answer;
  try {
    answer = await fetchFeeder();
  } catch (error) {
    if (error instanceof TuyaError && error.signIn) {
      getDb().update(feederStatus).set({ signIn: true }).run();
    }
    throw error;
  }
  const before = storedStatus();
  const row: Omit<FeederStatus, 'backgroundAt'> = {
    id: ONLY,
    ...answer,
    // A text Hive can't read counts as no answer about the schedule, never as an empty one.
    plan: readPlan(answer.plan) === null ? null : answer.plan,
    readAt: new Date().toISOString(),
    signIn: false,
  };
  getDb()
    .insert(feederStatus)
    .values(row)
    .onConflictDoUpdate({ target: feederStatus.id, set: row })
    .run();
  // The number of the last feeding changed, so there was one. The same number says nothing.
  if (before && before.report !== null && row.report !== null && row.report !== before.report) {
    noteReport(row.report);
  }
  return { ...row, backgroundAt: before?.backgroundAt ?? null };
}

export const noteBackgroundCheck = (at: Date): void => {
  getDb().update(feederStatus).set({ backgroundAt: at.toISOString() }).run();
};
