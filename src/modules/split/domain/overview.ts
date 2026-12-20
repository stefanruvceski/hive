// Pure Split logic for screens: a group's ledger, my balances and the category list.
// Tested in overview.test.ts.

import { debts, type GroupLedger, type PaymentLike, withMe } from './balances';
import type { ExpenseLike } from './splits';

/** Fixed for now; stored by name on each expense. */
export const categories = [
  { name: 'General', emoji: '🧾' },
  { name: 'Food', emoji: '🍽️' },
  { name: 'Groceries', emoji: '🛒' },
  { name: 'Drinks', emoji: '🍻' },
  { name: 'Transport', emoji: '🚕' },
  { name: 'Fuel', emoji: '⛽' },
  { name: 'Stay', emoji: '🏨' },
  { name: 'Rent', emoji: '🏠' },
  { name: 'Utilities', emoji: '💡' },
  { name: 'Fun', emoji: '🎟️' },
  { name: 'Shopping', emoji: '🛍️' },
  { name: 'Gifts', emoji: '🎁' },
  { name: 'Health', emoji: '💊' },
  { name: 'Other', emoji: '📦' },
] as const;

export const categoryEmoji = (name: string): string =>
  categories.find((c) => c.name === name)?.emoji ?? '🧾';

type GroupRow = { id: string; members: readonly string[]; simplify: boolean; currency: string };
type ExpenseRow = ExpenseLike & { groupId: string };
type PaymentRow = { groupId: string; fromId: string; toId: string; amountMinor: number };

export function ledgerOf(
  group: GroupRow,
  expenses: readonly ExpenseRow[],
  payments: readonly PaymentRow[],
): GroupLedger {
  return {
    members: group.members,
    simplify: group.simplify,
    expenses: expenses.filter((e) => e.groupId === group.id),
    payments: payments
      .filter((p) => p.groupId === group.id)
      .map((p): PaymentLike => ({ fromId: p.fromId, toId: p.toId, amount: p.amountMinor })),
  };
}

/** My balance in a group: + I'm owed, − I owe (as the group's debts say, simplified or not). */
export function myBalance(ledger: GroupLedger, me: string): number {
  let sum = 0;
  for (const v of withMe(debts(ledger), me).values()) sum += v;
  return sum;
}

export type Totals = { owed: Map<string, number>; owe: Map<string, number> };

/** Over every group, by currency: what others owe me and what I owe. */
export function myTotals(
  groups: readonly GroupRow[],
  expenses: readonly ExpenseRow[],
  payments: readonly PaymentRow[],
  me: string,
): Totals {
  const owed = new Map<string, number>();
  const owe = new Map<string, number>();
  for (const g of groups) {
    for (const v of withMe(debts(ledgerOf(g, expenses, payments)), me).values()) {
      const target = v > 0 ? owed : owe;
      target.set(g.currency, (target.get(g.currency) ?? 0) + Math.abs(v));
    }
  }
  return { owed, owe };
}

/** With each other person over every group, by currency: + they owe me, − I owe them. */
export function withPeople(
  groups: readonly GroupRow[],
  expenses: readonly ExpenseRow[],
  payments: readonly PaymentRow[],
  me: string,
): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const g of groups) {
    for (const [person, v] of withMe(debts(ledgerOf(g, expenses, payments)), me)) {
      const byCurrency = out.get(person) ?? new Map<string, number>();
      byCurrency.set(g.currency, (byCurrency.get(g.currency) ?? 0) + v);
      out.set(person, byCurrency);
    }
  }
  return out;
}

/** `YYYY-MM` sections, newest first, of anything dated. */
export function byMonth<T extends { date: string }>(list: readonly T[]): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const x of list) {
    const month = x.date.slice(0, 7);
    map.set(month, [...(map.get(month) ?? []), x]);
  }
  return [...map].sort(([a], [b]) => b.localeCompare(a));
}
