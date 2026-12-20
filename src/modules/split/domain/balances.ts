// Pure Split logic: balances and who pays whom. Everything is in the group's currency, minor units.
// Tested in balances.test.ts.

import { allocate, converted, type ExpenseLike, shares } from './splits';

export type PaymentLike = { fromId: string; toId: string; amount: number };
export type Debt = { fromId: string; toId: string; amount: number };

export type GroupLedger = {
  members: readonly string[];
  simplify: boolean;
  expenses: readonly ExpenseLike[];
  payments: readonly PaymentLike[];
};

const add = (map: Map<string, number>, id: string, v: number) =>
  map.set(id, (map.get(id) ?? 0) + v);

/** Per person: what they paid minus their share, plus settle-ups (+ = others owe them). Sums to 0. */
export function net(g: Omit<GroupLedger, 'simplify'>): Map<string, number> {
  const out = new Map<string, number>(g.members.map((m) => [m, 0]));
  for (const e of g.expenses) {
    for (const [id, v] of Object.entries(converted(e, e.paidBy))) add(out, id, v);
    for (const [id, v] of Object.entries(converted(e, shares(e, g.members)))) add(out, id, -v);
  }
  for (const p of g.payments) {
    add(out, p.fromId, p.amount);
    add(out, p.toId, -p.amount);
  }
  return out;
}

/**
 * Who owes whom without simplifying: on each expense every sharer owes the payers in proportion to
 * what they paid; each pair is then netted (A→B 30 and B→A 10 is A→B 20). Settle-ups reduce the pair.
 * Shares are divided among the payers in whole minor units, so every person's debts add up to
 * exactly their `net()` balance.
 */
export function pairwise(g: Omit<GroupLedger, 'simplify'>): Debt[] {
  const owe = new Map<string, number>();
  const key = (a: string, b: string) => `${a}\u0000${b}`;
  const people = new Set<string>(g.members);
  const owes = (from: string, to: string, v: number) => {
    if (from === to || v === 0) return;
    people.add(from).add(to);
    owe.set(key(from, to), (owe.get(key(from, to)) ?? 0) + v);
  };
  for (const e of g.expenses) {
    const paid = converted(e, e.paidBy);
    const paidTotal = Object.values(paid).reduce((s, v) => s + v, 0);
    if (paidTotal <= 0) continue;
    // Each sharer's part is divided over what the payers are still owed, and the last sharer takes
    // exactly what is left: every payer then gets back exactly what they paid.
    const left = new Map(Object.entries(paid));
    const sharers = Object.entries(converted(e, shares(e, g.members)));
    const leftTotal = () => [...left.values()].reduce((s, v) => s + v, 0);
    sharers.forEach(([who, share], index) => {
      const last = index === sharers.length - 1 && leftTotal() === share;
      const parts = last ? Object.fromEntries(left) : allocate(share, [...left]);
      for (const [payer, part] of Object.entries(parts)) {
        owes(who, payer, part);
        left.set(payer, (left.get(payer) ?? 0) - part);
      }
    });
  }
  for (const p of g.payments) owes(p.toId, p.fromId, p.amount);
  const list = [...people];
  const out: Debt[] = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i] as string;
      const b = list[j] as string;
      const v = (owe.get(key(a, b)) ?? 0) - (owe.get(key(b, a)) ?? 0);
      if (v > 0) out.push({ fromId: a, toId: b, amount: v });
      else if (v < 0) out.push({ fromId: b, toId: a, amount: -v });
    }
  }
  return out.sort((x, y) => y.amount - x.amount);
}

/**
 * The fewest transfers that settle `balances`: the biggest debtor pays the biggest creditor, again
 * and again (at most people − 1 transfers). A owes B 20 and B owes C 20 becomes A pays C 20.
 */
export function simplify(balances: ReadonlyMap<string, number>): Debt[] {
  const debtors = [...balances].filter(([, v]) => v < 0).map(([id, v]) => ({ id, left: -v }));
  const creditors = [...balances].filter(([, v]) => v > 0).map(([id, v]) => ({ id, left: v }));
  const out: Debt[] = [];
  const biggest = (list: { id: string; left: number }[]) =>
    list.reduce((best, x) => (x.left > best.left ? x : best));
  while (debtors.some((d) => d.left > 0) && creditors.some((c) => c.left > 0)) {
    const d = biggest(debtors.filter((x) => x.left > 0));
    const c = biggest(creditors.filter((x) => x.left > 0));
    const v = Math.min(d.left, c.left);
    out.push({ fromId: d.id, toId: c.id, amount: v });
    d.left -= v;
    c.left -= v;
  }
  return out;
}

/** The group's open debts: simplified or pair by pair, as the group is set. */
export const debts = (g: GroupLedger): Debt[] => (g.simplify ? simplify(net(g)) : pairwise(g));

/** How many transfers simplifying saves (0 when it changes nothing). */
export const transfersSaved = (g: GroupLedger): number =>
  Math.max(0, pairwise(g).length - simplify(net(g)).length);

/** `me`'s side of `list`: + they owe me, − I owe them, by the other person. */
export function withMe(list: readonly Debt[], me: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const d of list) {
    if (d.toId === me) add(out, d.fromId, d.amount);
    else if (d.fromId === me) add(out, d.toId, -d.amount);
  }
  return out;
}

/** What `fromId` owes `toId` right now, as the group's debts say (0 if nothing). */
export function owedBetween(g: GroupLedger, fromId: string, toId: string): number {
  return debts(g).find((d) => d.fromId === fromId && d.toId === toId)?.amount ?? 0;
}
