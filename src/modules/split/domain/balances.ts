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
 * exactly their `net()` balance. A share below zero (saved by older versions, "Adjust −") is money
 * that person is owed, so it counts like a payment.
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
    // What each person gets back from this expense, and what each owes for it.
    const left = new Map(Object.entries(converted(e, e.paidBy)));
    const sharers: [string, number][] = [];
    for (const [who, share] of Object.entries(converted(e, shares(e, g.members)))) {
      if (share < 0) add(left, who, -share);
      else sharers.push([who, share]);
    }
    const leftTotal = () => [...left.values()].reduce((s, v) => s + v, 0);
    if (leftTotal() <= 0) continue;
    // Each sharer's part is divided over what the payers are still owed, and the last sharer takes
    // exactly what is left: every payer then gets back exactly what they paid.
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

type Side = { id: string; left: number };

/** The biggest debtor pays the biggest creditor, again and again: at most people − 1 transfers. */
function settleGreedily(balances: Iterable<readonly [string, number]>): Debt[] {
  const all = [...balances];
  const debtors = all.filter(([, v]) => v < 0).map(([id, v]): Side => ({ id, left: -v }));
  const creditors = all.filter(([, v]) => v > 0).map(([id, v]): Side => ({ id, left: v }));
  const out: Debt[] = [];
  const biggest = (list: Side[]) => list.reduce((best, x) => (x.left > best.left ? x : best));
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

/** Finding the true minimum doubles with every person; past this many the greedy answer stands. */
const MAX_EXACT_PEOPLE = 12;

/**
 * `open` balances cut into as many parts as possible that each add up to zero. A part of k people
 * settles in k − 1 transfers, so the most parts means the fewest transfers.
 */
function zeroSumParts(
  open: readonly (readonly [string, number])[],
): (readonly [string, number])[][] {
  const size = 1 << open.length;
  const sum = new Array<number>(size).fill(0);
  const parts = new Array<number>(size).fill(0);
  for (let mask = 1; mask < size; mask++) {
    let best = 0;
    for (let i = 0; i < open.length; i++) {
      if (!(mask & (1 << i))) continue;
      const rest = mask ^ (1 << i);
      sum[mask] = (sum[rest] ?? 0) + (open[i]?.[1] ?? 0);
      best = Math.max(best, parts[rest] ?? 0);
    }
    parts[mask] = best + (sum[mask] === 0 ? 1 : 0);
  }
  // Walk back from everyone: each time the count drops, one zero-sum part is complete.
  const out: (readonly [string, number])[][] = [];
  let part: (readonly [string, number])[] = [];
  let mask = size - 1;
  while (mask > 0) {
    const need = (parts[mask] ?? 0) - (sum[mask] === 0 ? 1 : 0);
    const i = open.findIndex((_, n) => mask & (1 << n) && parts[mask ^ (1 << n)] === need);
    const person = open[i];
    if (!person) break;
    if (sum[mask] === 0 && part.length > 0) {
      out.push(part);
      part = [];
    }
    part.push(person);
    mask ^= 1 << i;
  }
  if (part.length > 0) out.push(part);
  return out;
}

/**
 * The transfers that settle `balances`, as few as possible: A owes B 20 and B owes C 20 becomes A
 * pays C 20. Exactly the fewest up to 12 people with an open balance, never more than people − 1.
 */
export function simplify(balances: ReadonlyMap<string, number>): Debt[] {
  const greedy = settleGreedily(balances);
  const open = [...balances].filter(([, v]) => v !== 0);
  const debtors = open.filter(([, v]) => v < 0).length;
  // Everyone has to take part in a transfer, so this many are always needed.
  const atLeast = Math.max(debtors, open.length - debtors);
  if (greedy.length <= atLeast || open.length > MAX_EXACT_PEOPLE) return greedy;
  const fewest = zeroSumParts(open).flatMap(settleGreedily);
  return fewest.length < greedy.length ? fewest.sort((a, b) => b.amount - a.amount) : greedy;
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
