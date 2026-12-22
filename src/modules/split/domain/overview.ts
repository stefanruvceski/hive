// Pure Split logic for screens: a group's ledger, my balances and the category list.
// Tested in overview.test.ts.

import { normalizeSearch } from '@/utils/search-text';

import { type Debt, debts, type GroupLedger, type PaymentLike, withMe } from './balances';
import { converted, type ExpenseLike, groupAmount, shares } from './splits';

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

/** By group id: my side of its debts (+ they owe me, − I owe them), by the other person. */
export type MyDebts = ReadonlyMap<string, ReadonlyMap<string, number>>;

/**
 * My side of every group's debts, worked out once per group: Home's totals, group rows and people all
 * read from this one result.
 */
export function myDebts(
  groups: readonly GroupRow[],
  expenses: readonly ExpenseRow[],
  payments: readonly PaymentRow[],
  me: string,
): MyDebts {
  const expensesOf = groupBy(expenses, (e) => e.groupId);
  const paymentsOf = groupBy(payments, (p) => p.groupId);
  return new Map(
    groups.map((g) => [
      g.id,
      withMe(debts(ledgerOf(g, expensesOf.get(g.id) ?? [], paymentsOf.get(g.id) ?? [])), me),
    ]),
  );
}

/** Rows by a key, keeping their order. */
export function groupBy<T>(rows: readonly T[], key: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const list = map.get(key(row));
    if (list) list.push(row);
    else map.set(key(row), [row]);
  }
  return map;
}

/** My balance in one group of `mine`: + I'm owed, − I owe. */
export function balanceIn(mine: MyDebts, groupId: string): number {
  let sum = 0;
  for (const v of mine.get(groupId)?.values() ?? []) sum += v;
  return sum;
}

/** Over `groups`, by currency: what others owe me and what I owe. */
export function totalsOf(groups: readonly GroupRow[], mine: MyDebts): Totals {
  const owed = new Map<string, number>();
  const owe = new Map<string, number>();
  for (const g of groups) {
    for (const v of mine.get(g.id)?.values() ?? []) {
      const target = v > 0 ? owed : owe;
      target.set(g.currency, (target.get(g.currency) ?? 0) + Math.abs(v));
    }
  }
  return { owed, owe };
}

/** With each other person over `groups`, by currency: + they owe me, − I owe them. */
export function peopleOf(
  groups: readonly GroupRow[],
  mine: MyDebts,
): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const g of groups) {
    for (const [person, v] of mine.get(g.id) ?? []) {
      const byCurrency = out.get(person) ?? new Map<string, number>();
      byCurrency.set(g.currency, (byCurrency.get(g.currency) ?? 0) + v);
      out.set(person, byCurrency);
    }
  }
  return out;
}

/** `totalsOf` for groups whose debts are not worked out yet. */
export const myTotals = (
  groups: readonly GroupRow[],
  expenses: readonly ExpenseRow[],
  payments: readonly PaymentRow[],
  me: string,
): Totals => totalsOf(groups, myDebts(groups, expenses, payments, me));

/** `peopleOf` for groups whose debts are not worked out yet. */
export const withPeople = (
  groups: readonly GroupRow[],
  expenses: readonly ExpenseRow[],
  payments: readonly PaymentRow[],
  me: string,
): Map<string, Map<string, number>> => peopleOf(groups, myDebts(groups, expenses, payments, me));

/** `YYYY-MM` sections, newest first, of anything dated. */
export function byMonth<T extends { date: string }>(list: readonly T[]): [string, T[]][] {
  return [...groupBy(list, (x) => x.date.slice(0, 7))].sort(([a], [b]) => b.localeCompare(a));
}

/** An expense or a settle-up in a group's history. */
export type Activity<E, P> = { kind: 'expense'; row: E } | { kind: 'payment'; row: P };

type Dated = { date: string; createdAt: string };

/** Expenses and settle-ups as one history: by day, then by when they were added, newest first. */
export function activityOf<E extends Dated, P extends Dated>(
  expenses: readonly E[],
  payments: readonly P[],
): Activity<E, P>[] {
  const all: Activity<E, P>[] = [
    ...expenses.map((row) => ({ kind: 'expense' as const, row })),
    ...payments.map((row) => ({ kind: 'payment' as const, row })),
  ];
  return all.sort(
    (a, b) =>
      b.row.date.localeCompare(a.row.date) || b.row.createdAt.localeCompare(a.row.createdAt),
  );
}

/** Whether any of `texts` contains `query`, in either script and with or without diacritics. */
export function matches(query: string, texts: readonly string[]): boolean {
  const wanted = normalizeSearch(query);
  return wanted === '' || texts.some((text) => normalizeSearch(text).includes(wanted));
}

/** What a group spent in its currency, and how much of that was `me`'s share. */
export function spent(
  expenses: readonly ExpenseLike[],
  members: readonly string[],
  me: string | undefined,
): { total: number; mine: number } {
  let total = 0;
  let mine = 0;
  for (const e of expenses) {
    total += groupAmount(e);
    if (me) mine += converted(e, shares(e, members))[me] ?? 0;
  }
  return { total, mine };
}

/** What one expense means for `me`, in the group's currency. */
export type MyPart = { kind: 'lent' | 'borrowed' | 'even' | 'none'; amount: number };

export function myPart(e: ExpenseLike, members: readonly string[], me: string): MyPart {
  const paid = converted(e, e.paidBy)[me] ?? 0;
  const share = converted(e, shares(e, members))[me] ?? 0;
  const amount = paid - share;
  if (amount > 0) return { kind: 'lent', amount };
  if (amount < 0) return { kind: 'borrowed', amount: -amount };
  // I paid exactly my own part, which is not the same as having nothing to do with it.
  return paid === 0 ? { kind: 'none', amount: groupAmount(e) } : { kind: 'even', amount: paid };
}

/** The group's debts as text to send: friends cannot see this phone. */
export function balanceText(
  groupName: string,
  open: readonly Debt[],
  name: (id: string) => string,
  format: (amount: number) => string,
): string {
  if (open.length === 0) return `${groupName}: all settled up.`;
  const lines = open.map((d) => `${name(d.fromId)} → ${name(d.toId)}: ${format(d.amount)}`);
  return [`${groupName}, who owes whom:`, ...lines].join('\n');
}
