// The last errors the app ran into, kept on the phone for "Report a problem" (Settings). Nothing is
// sent anywhere by itself. Messages are cleaned first: the user may share them.
import { desc, eq, lte } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { coreErrorLog } from '@/lib/db/schema';

export type LoggedError = typeof coreErrorLog.$inferSelect;

const MAX_ROWS = 200;
const MAX_LENGTH = 500;

/**
 * An error's message without personal data: a link keeps only its host (a receipt's link holds the
 * whole receipt), a failed query loses its values, and text quoted from a file or an answer goes.
 */
export function cleanErrorMessage(error: unknown): string {
  // JSON.parse quotes the text it could not read.
  if (error instanceof SyntaxError) return 'SyntaxError';
  const parts: string[] = [];
  let current: unknown = error;
  // Drizzle and fetch wrap the real reason in `cause`.
  while (current !== undefined && current !== null && parts.length < 3) {
    parts.push(current instanceof Error ? `${current.name}: ${current.message}` : String(current));
    current = current instanceof Error ? current.cause : undefined;
  }
  return parts
    .map((part) =>
      part
        .replace(/\nparams:[\s\S]*$/, '')
        .replace(/\b(https?):\/\/([^/\s?#"']+)[^\s"']*/gi, '$1://$2/…')
        .replace(/\b(?:content|file):\/\/[^\s"']*/gi, '[file]'),
    )
    .join(' < ')
    .slice(0, MAX_LENGTH);
}

/** Notes an error. Never throws: it runs where something already went wrong. */
export function logAppError(source: string, error: unknown): void {
  try {
    const db = getDb();
    const message = cleanErrorMessage(error);
    const at = Date.now();
    const last = db.select().from(coreErrorLog).orderBy(desc(coreErrorLog.id)).limit(1).get();
    // The same error over and over (a failing refetch) must not push out the others.
    if (last?.source === source && last.message === message) {
      db.update(coreErrorLog).set({ at }).where(eq(coreErrorLog.id, last.id)).run();
      return;
    }
    const { id } = db
      .insert(coreErrorLog)
      .values({ at, source, message })
      .returning({ id: coreErrorLog.id })
      .get();
    db.delete(coreErrorLog)
      .where(lte(coreErrorLog.id, id - MAX_ROWS))
      .run();
  } catch {
    // No database to write to (it may be what failed).
  }
}

/** The noted errors, the newest first. */
export function readErrorLog(): LoggedError[] {
  return getDb().select().from(coreErrorLog).orderBy(desc(coreErrorLog.id)).all();
}

export function clearErrorLog(): void {
  getDb().delete(coreErrorLog).run();
}
