// Writes an expense with its payers, shares and items, and makes the copies of repeating ones.
// Everything here runs inside a transaction its caller opened (queries.ts).
import { and, eq, inArray, isNotNull, isNull, ne } from 'drizzle-orm';

import type { DbTx } from '@/lib/events';

import {
  splitExpenses,
  splitGroups,
  splitItemPeople,
  splitItems,
  splitPayers,
  splitShares,
} from './schema';
import { newId } from '../domain/ids';
import { dueDays } from '../domain/repeat';
import type { ExpenseItem } from '../domain/splits';

type ExpenseRow = typeof splitExpenses.$inferSelect;

export type StoredExpense = ExpenseRow & {
  paidBy: Readonly<Record<string, number>>;
  values: Readonly<Record<string, number>>;
  items: readonly ExpenseItem[];
};

/** Inserts or replaces an expense and everything under it. */
export function writeExpense(tx: DbTx, { paidBy, values, items, ...row }: StoredExpense): void {
  const { id, ...rest } = row;
  // Updated in place, not replaced: replacing the row would cascade.
  tx.insert(splitExpenses)
    .values(row)
    .onConflictDoUpdate({ target: splitExpenses.id, set: rest })
    .run();
  tx.delete(splitPayers).where(eq(splitPayers.expenseId, id)).run();
  tx.delete(splitShares).where(eq(splitShares.expenseId, id)).run();
  tx.delete(splitItems).where(eq(splitItems.expenseId, id)).run();
  writeChildren(tx, row, { paidBy, values, items });
}

function writeChildren(
  tx: DbTx,
  { id, method }: Pick<ExpenseRow, 'id' | 'method'>,
  { paidBy, values, items }: Pick<StoredExpense, 'paidBy' | 'values' | 'items'>,
): void {
  const payers = Object.entries(paidBy).filter(([, v]) => v !== 0);
  if (payers.length > 0) {
    tx.insert(splitPayers)
      .values(payers.map(([personId, amountMinor]) => ({ expenseId: id, personId, amountMinor })))
      .run();
  }
  if (method === 'items') {
    items.forEach((item, position) => {
      const itemId = newId();
      tx.insert(splitItems)
        .values({
          id: itemId,
          expenseId: id,
          name: item.name.trim(),
          amountMinor: item.amount,
          position,
        })
        .run();
      if (item.people.length > 0) {
        tx.insert(splitItemPeople)
          .values(item.people.map((personId) => ({ itemId, personId })))
          .run();
      }
    });
    return;
  }
  const shares = Object.entries(values);
  if (shares.length > 0) {
    tx.insert(splitShares)
      .values(shares.map(([personId, value]) => ({ expenseId: id, personId, value })))
      .run();
  }
}

/**
 * Whether an expense is still a copy of its template after moving to `date`. A template has one copy
 * per day, so a copy moved onto another one becomes an expense of its own instead of being refused.
 */
export function repeatOfAfterMove(tx: DbTx, copy: ExpenseRow, date: string): string | null {
  if (!copy.repeatOf) return null;
  const taken = tx
    .select({ id: splitExpenses.id })
    .from(splitExpenses)
    .where(
      and(
        eq(splitExpenses.repeatOf, copy.repeatOf),
        eq(splitExpenses.date, date),
        ne(splitExpenses.id, copy.id),
      ),
    )
    .get();
  return taken ? null : copy.repeatOf;
}

/** Marks a group's repeating expenses as handled up to `today`. */
export function skipRepeatsUntil(tx: DbTx, groupId: string, today: string): void {
  const templates = tx
    .select({ id: splitExpenses.id, through: splitExpenses.repeatThrough })
    .from(splitExpenses)
    .where(and(eq(splitExpenses.groupId, groupId), isNotNull(splitExpenses.repeat)))
    .all();
  for (const { id, through } of templates) {
    if (through && through >= today) continue;
    tx.update(splitExpenses).set({ repeatThrough: today }).where(eq(splitExpenses.id, id)).run();
  }
}

/** Adds every copy due up to `today` in the groups in use; returns how many were added. */
export function addRepeats(tx: DbTx, today: string): number {
  const live = tx
    .select({ id: splitGroups.id })
    .from(splitGroups)
    .where(isNull(splitGroups.archivedAt));
  const templates = tx
    .select()
    .from(splitExpenses)
    .where(and(isNotNull(splitExpenses.repeat), inArray(splitExpenses.groupId, live)))
    .all();
  let added = 0;
  for (const template of templates) {
    if (!template.repeat) continue;
    const { date, repeat, repeatThrough: through } = template;
    const days = dueDays({ date, repeat, through }, today);
    if (days.length === 0) continue;
    const children = readChildren(tx, template.id);
    for (const day of days) {
      const copy = {
        ...template,
        id: newId(),
        date: day,
        repeat: null,
        repeatOf: template.id,
        repeatThrough: null,
        createdAt: new Date().toISOString(),
      };
      // One copy per template and day (a unique index), whatever else is running.
      const { changes } = tx.insert(splitExpenses).values(copy).onConflictDoNothing().run();
      if (changes === 0) continue;
      writeChildren(tx, copy, children);
      added += 1;
    }
    tx.update(splitExpenses)
      .set({ repeatThrough: today })
      .where(eq(splitExpenses.id, template.id))
      .run();
  }
  return added;
}

function readChildren(tx: DbTx, id: string) {
  const items = tx
    .select()
    .from(splitItems)
    .where(eq(splitItems.expenseId, id))
    .orderBy(splitItems.position)
    .all();
  return {
    paidBy: Object.fromEntries(
      tx
        .select()
        .from(splitPayers)
        .where(eq(splitPayers.expenseId, id))
        .all()
        .map((p) => [p.personId, p.amountMinor]),
    ),
    values: Object.fromEntries(
      tx
        .select()
        .from(splitShares)
        .where(eq(splitShares.expenseId, id))
        .all()
        .map((s) => [s.personId, s.value]),
    ),
    items: items.map((item) => ({
      name: item.name,
      amount: item.amountMinor,
      people: tx
        .select()
        .from(splitItemPeople)
        .where(eq(splitItemPeople.itemId, item.id))
        .all()
        .map((p) => p.personId),
    })),
  };
}
