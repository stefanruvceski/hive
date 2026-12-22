// Pure Split logic: who owes what on one expense. Amounts are integer minor units and the parts
// always add up to the whole exactly. Tested in splits.test.ts.

import { allocate as allocateAmount, formatNumber, maxMinor } from '@/utils/amount';

import type { SplitMethod } from '../data/schema';

export type ExpenseItem = { name: string; amount: number; people: readonly string[] };

/** What the math needs from an expense (amounts in the expense's own currency). */
export type ExpenseLike = {
  amount: number;
  /** Group currency per one unit of the expense's currency. */
  rate: number;
  method: SplitMethod;
  /** personId → paid (minor units). */
  paidBy: Readonly<Record<string, number>>;
  /** personId → the method's input (see `splitMethods` in data/schema.ts). */
  values: Readonly<Record<string, number>>;
  items: readonly ExpenseItem[];
};

export type Shares = Record<string, number>;

/**
 * `total` shared by `weights` with the largest-remainder method: parts add up to `total` exactly and
 * the rounding leftovers go to the biggest fractions (ties: listed order). Zero/negative weights get nothing.
 */
export function allocate(total: number, weights: readonly (readonly [string, number])[]): Shares {
  // One largest-remainder implementation for the whole app (utils/amount); Split keys it by person.
  const positive = weights.filter(([, w]) => w > 0);
  if (positive.length === 0) return {};
  const parts = allocateAmount(
    total,
    positive.map(([, w]) => w),
  );
  return Object.fromEntries(positive.map(([id], i) => [id, parts[i] ?? 0]));
}

const sumOf = (values: Iterable<number>): number => {
  let s = 0;
  for (const v of values) s += v;
  return s;
};

export const total = (shares: Readonly<Record<string, number>>): number =>
  sumOf(Object.values(shares));

/** The people an equal split includes: those marked with a value > 0, or every member when none is. */
export function included(e: Pick<ExpenseLike, 'values'>, members: readonly string[]): string[] {
  const marked = Object.entries(e.values)
    .filter(([, v]) => v > 0)
    .map(([id]) => id);
  if (marked.length === 0) return [...members];
  return [
    ...members.filter((m) => marked.includes(m)),
    ...marked.filter((m) => !members.includes(m)),
  ];
}

/** Each person's share of `e`, in its own currency. `members` is the group's order. */
export function shares(e: ExpenseLike, members: readonly string[]): Shares {
  switch (e.method) {
    case 'equal':
      return allocate(
        e.amount,
        included(e, members).map((id) => [id, 1] as const),
      );
    case 'exact':
      return Object.fromEntries(Object.entries(e.values).filter(([, v]) => v !== 0));
    case 'percent':
    case 'shares':
      return allocate(e.amount, Object.entries(e.values));
    case 'adjust': {
      const ids = Object.keys(e.values);
      const equal = allocate(
        e.amount - total(e.values),
        ids.map((id) => [id, 1] as const),
      );
      return Object.fromEntries(ids.map((id) => [id, (e.values[id] ?? 0) + (equal[id] ?? 0)]));
    }
    case 'items': {
      const out: Shares = {};
      for (const item of e.items) {
        const parts = allocate(
          item.amount,
          item.people.map((id) => [id, 1] as const),
        );
        for (const [id, v] of Object.entries(parts)) out[id] = (out[id] ?? 0) + v;
      }
      // Tax, tip or service: what the lines leave of the total, in proportion to each person's lines.
      const extra = e.amount - sumOf(e.items.map((i) => i.amount));
      const spread = allocate(extra, Object.entries(out));
      for (const [id, v] of Object.entries(spread)) out[id] = (out[id] ?? 0) + v;
      return out;
    }
  }
}

/** The expense's total in the group's currency. */
export const groupAmount = (e: Pick<ExpenseLike, 'amount' | 'rate'>): number =>
  e.rate === 1 ? e.amount : Math.round(e.amount * e.rate);

/**
 * `parts` (in the expense's currency) in the group's currency. Each part is converted at the rate
 * and the rounding is settled by largest remainder, so the parts add up to the converted total
 * exactly; negative parts (a discount, an "Adjust −") stay negative.
 */
export function converted(e: Pick<ExpenseLike, 'amount' | 'rate'>, parts: Shares): Shares {
  if (e.rate === 1) return parts;
  const entries = Object.entries(parts);
  const exact = entries.map(([id, v]) => ({ id, value: v * e.rate }));
  const target = Math.round(sumOf(entries.map(([, v]) => v)) * e.rate);
  const out: Shares = {};
  for (const { id, value } of exact) out[id] = Math.floor(value);
  let left = target - sumOf(Object.values(out));
  const order = exact
    .map((x, index) => ({ ...x, index, frac: x.value - Math.floor(x.value) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index);
  for (let i = 0; left > 0 && order.length > 0; i++, left--) {
    const id = order[i % order.length]?.id;
    if (id !== undefined) out[id] = (out[id] ?? 0) + 1;
  }
  return out;
}

/** An amount in a message, without its currency: 9050 → "90,5". */
const formatPlain = (minor: number): string => formatNumber(minor / 100);

/** Everyone an expense names: who paid, who shares it and who had an item. */
export function peopleOn(e: Pick<ExpenseLike, 'method' | 'paidBy' | 'values' | 'items'>): string[] {
  return [
    ...new Set([
      ...Object.keys(e.paidBy),
      ...(e.method === 'items' ? [] : Object.keys(e.values)),
      ...(e.method === 'items' ? e.items.flatMap((item) => item.people) : []),
    ]),
  ];
}

/** An equal split nobody was marked on: it means "everyone", so it follows the group's members. */
export const isOpenEqual = (e: Pick<ExpenseLike, 'method' | 'values'>): boolean =>
  e.method === 'equal' && !Object.values(e.values).some((v) => v > 0);

/** Why `e` can't be saved as it is, or null when it adds up. */
export function problem(
  e: ExpenseLike & { title: string },
  members: readonly string[],
): string | null {
  const wrong = wrongParts(e, members);
  if (wrong) return wrong;
  // Anyone else would owe (or be owed) money in a group they are not in.
  if (peopleOn(e).some((id) => !members.includes(id))) {
    return 'Someone on this expense is not in the group. Take them out, or add them to the group.';
  }
  return null;
}

function wrongParts(e: ExpenseLike & { title: string }, members: readonly string[]): string | null {
  if (e.title.trim() === '') return 'Say what it was for.';
  if (e.amount <= 0) return 'Enter an amount.';
  if (!(e.rate > 0)) return 'Set the exchange rate.';
  if (groupAmount(e) > maxMinor) return 'That amount is too large.';
  if (Object.values(e.paidBy).some((v) => v < 0)) return 'Nobody can pay less than zero.';
  const paid = total(e.paidBy);
  if (paid === 0) return 'Pick who paid.';
  if (paid !== e.amount) {
    return `Who paid adds up to ${formatPlain(paid)}, not ${formatPlain(e.amount)}.`;
  }
  switch (e.method) {
    case 'equal':
      return included(e, members).length === 0 ? 'Pick who shares it.' : null;
    case 'exact': {
      if (Object.values(e.values).some((v) => v < 0)) return 'Amounts can’t be negative.';
      const sum = total(e.values);
      return sum === e.amount
        ? null
        : `The amounts add up to ${formatPlain(sum)}, not ${formatPlain(e.amount)}.`;
    }
    case 'percent': {
      if (Object.values(e.values).some((v) => v < 0)) return 'A percentage cannot be negative.';
      const sum = total(e.values);
      return Math.abs(sum - 100) <= 0.01
        ? null
        : `The percentages add up to ${formatNumber(sum)}, not 100.`;
    }
    case 'shares':
      if (Object.values(e.values).some((v) => v < 0)) return 'A share cannot be negative.';
      return Object.values(e.values).some((v) => v > 0) ? null : 'Give someone a share.';
    case 'adjust':
      if (Object.keys(e.values).length === 0) return 'Pick who shares it.';
      if (total(e.values) > e.amount) return 'The adjustments are more than the total.';
      // A part below zero would be money owed for taking part, which nobody means by "less".
      return Object.values(shares(e, members)).some((v) => v < 0)
        ? 'An adjustment takes off more than that person’s part.'
        : null;
    case 'items':
      if (e.items.length === 0) return 'Add the items.';
      if (e.items.some((i) => i.people.length === 0)) return 'Every item needs someone.';
      if (e.items.some((i) => i.amount <= 0)) return 'Every item needs an amount.';
      return sumOf(e.items.map((i) => i.amount)) > e.amount
        ? 'The items are more than the total.'
        : null;
  }
}
