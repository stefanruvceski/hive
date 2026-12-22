// Pure Split logic behind the expense form: field text ↔ stored values. Tested in expense-form.test.ts.

import { minorToField, normalizeDecimal, numberToField } from '@/utils/amount';
import { normalizeSearch } from '@/utils/search-text';

import type { SplitMethod } from '../data/schema';

/** "12", "12.5", "−3,20" → minor units (may be zero or negative); null when it isn't a number. */
export function parseSigned(text: string): number | null {
  const t = normalizeDecimal(text);
  if (t === '') return 0;
  const match = /^(-?)(\d{1,12})(?:\.(\d{1,2}))?$/.exec(t);
  if (!match) return null;
  const minor = Number(match[2]) * 100 + Number((match[3] ?? '').padEnd(2, '0'));
  return match[1] === '-' ? -minor : minor;
}

/** "60", "12.5" → 60, 12.5; empty is 0; null when it isn't a non-negative number. */
export function parseNumber(text: string): number | null {
  const t = normalizeDecimal(text);
  if (t === '') return 0;
  return /^\d{1,9}(\.\d{1,4})?$/.test(t) ? Number(t) : null;
}

/** The per-person field text for a method from stored values (editing an expense). */
export function valuesToInputs(method: SplitMethod, values: Readonly<Record<string, number>>) {
  const out: Record<string, string> = {};
  for (const [id, v] of Object.entries(values)) {
    out[id] = method === 'exact' || method === 'adjust' ? minorToField(v) : numberToField(v);
  }
  return out;
}

export type ValuesResult = { values: Record<string, number> } | { error: string };

/**
 * Stored values from the form: `checked` for an equal split, the per-person text for the others.
 * Only members count; empty fields are zero.
 */
export function inputsToValues(
  method: SplitMethod,
  members: readonly string[],
  checked: ReadonlySet<string>,
  inputs: Readonly<Record<string, string>>,
): ValuesResult {
  if (method === 'items') return { values: {} };
  if (method === 'equal') {
    // Stored as it is, "nobody" would mean "everyone" and follow whoever joins the group later.
    if (!members.some((m) => checked.has(m))) return { error: 'Pick who shares it.' };
    return { values: Object.fromEntries(members.filter((m) => checked.has(m)).map((m) => [m, 1])) };
  }
  const values: Record<string, number> = {};
  for (const m of members) {
    const text = inputs[m] ?? '';
    const v = method === 'exact' || method === 'adjust' ? parseSigned(text) : parseNumber(text);
    if (v === null) return { error: 'Check the numbers for each person.' };
    if (method === 'exact' && v < 0) return { error: 'Amounts can’t be negative.' };
    if (method === 'adjust' || v !== 0) values[m] = v;
  }
  return { values };
}

/** A default split stored on a group, kept to the current members. */
export function parseDefault(
  json: string | null,
  members: readonly string[],
): Record<string, number> | null {
  if (!json) return null;
  try {
    const data: unknown = JSON.parse(json);
    if (typeof data !== 'object' || data === null) return null;
    const out: Record<string, number> = {};
    for (const [id, v] of Object.entries(data as Record<string, unknown>)) {
      if (members.includes(id) && typeof v === 'number' && Number.isFinite(v)) out[id] = v;
    }
    return out;
  } catch {
    return null;
  }
}

export type SplitStart = {
  method: SplitMethod;
  /** Ticked for an equal split. */
  checked: string[];
  /** Per-person text of the other methods. */
  inputs: Record<string, string>;
};

/** How a split starts in the form: an expense's own, else the group's default, else equally. */
export function startSplit(
  group: {
    members: readonly string[];
    defaultMethod: SplitMethod | null;
    defaultValues: string | null;
  },
  expense?: { method: SplitMethod; values: Readonly<Record<string, number>> },
): SplitStart {
  const defaults = expense ? null : parseDefault(group.defaultValues, group.members);
  const method =
    expense?.method ?? (defaults && group.defaultMethod ? group.defaultMethod : 'equal');
  const values = expense?.values ?? defaults ?? {};
  const marked = Object.keys(values).filter((id) => (values[id] ?? 0) > 0);
  return {
    method,
    checked: method === 'equal' && marked.length > 0 ? marked : [...group.members],
    inputs: method === 'equal' ? {} : valuesToInputs(method, values),
  };
}

/** Members the group's default split says nothing about (they joined after it was set). */
export function withoutDefault(group: {
  members: readonly string[];
  defaultMethod: SplitMethod | null;
  defaultValues: string | null;
}): string[] {
  const defaults = group.defaultMethod ? parseDefault(group.defaultValues, group.members) : null;
  return defaults ? group.members.filter((m) => !(m in defaults)) : [];
}

/** Who paid, from one payer (the whole amount) or the per-person text of several. */
export function payersFrom(
  amount: number,
  single: string | null,
  several: Readonly<Record<string, string>> | null,
): Record<string, number> | null {
  if (several === null) return single ? { [single]: amount } : {};
  const out: Record<string, number> = {};
  for (const [id, text] of Object.entries(several)) {
    const v = parseSigned(text);
    if (v === null || v < 0) return null;
    if (v > 0) out[id] = v;
  }
  return out;
}

/** Minor units typed in the fields; anything that is not a number yet counts as zero. */
const sumTyped = (texts: Iterable<string>): number => {
  let sum = 0;
  for (const text of texts) sum += parseSigned(text) ?? 0;
  return sum;
};

/** What is still missing from an amount shared over `texts`: + left to give out, − too much. */
export const leftToAssign = (amount: number, texts: Iterable<string>): number =>
  amount - sumTyped(texts);

/** The percentages still missing from 100, to two decimals. */
export function percentLeft(texts: Iterable<string>): number {
  let sum = 0;
  for (const text of texts) sum += parseNumber(text) ?? 0;
  return Number((100 - sum).toFixed(2));
}

/** What the item lines add up to. */
export const itemsTotal = (items: readonly { amount: string }[]): number =>
  sumTyped(items.map((item) => item.amount));

type Dated = { groupId: string; title: string; category: string; createdAt: string };

/** The group of the expense added last, if `groupIds` (the ones to choose from) has it. */
export function lastUsedGroup(
  expenses: readonly Pick<Dated, 'groupId' | 'createdAt'>[],
  groupIds: readonly string[],
): string | null {
  let last: Pick<Dated, 'groupId' | 'createdAt'> | null = null;
  for (const e of expenses) {
    if (groupIds.includes(e.groupId) && (!last || e.createdAt > last.createdAt)) last = e;
  }
  return last?.groupId ?? null;
}

/** The category of the last expense called `title`, in any group; null when there is none. */
export function categoryFor(expenses: readonly Dated[], title: string): string | null {
  const wanted = normalizeSearch(title);
  if (!wanted) return null;
  let last: Dated | null = null;
  for (const e of expenses) {
    if ((!last || e.createdAt > last.createdAt) && normalizeSearch(e.title) === wanted) last = e;
  }
  return last?.category ?? null;
}

/** The rate last used from `currency` to a group in `groupCurrency`; null when never used. */
export function lastRate(
  expenses: readonly { groupId: string; currency: string; rate: number; createdAt: string }[],
  groups: readonly { id: string; currency: string }[],
  currency: string,
  groupCurrency: string,
): number | null {
  const same = new Set(groups.filter((g) => g.currency === groupCurrency).map((g) => g.id));
  let last: { rate: number; createdAt: string } | null = null;
  for (const e of expenses) {
    if (e.currency !== currency || !same.has(e.groupId)) continue;
    if (!last || e.createdAt > last.createdAt) last = e;
  }
  return last?.rate ?? null;
}

export type DefaultChoice = 'none' | 'percent' | 'shares';

/** A group's default split from its fields: each person's value in order, or what is wrong. */
export function defaultSplit(
  choice: DefaultChoice,
  parts: readonly { name: string; text: string }[],
): { values: number[] | null } | { error: string } {
  if (choice === 'none') return { values: null };
  const values: number[] = [];
  for (const { text } of parts) {
    const value = parseNumber(text);
    if (value === null) return { error: 'Check the numbers for each person.' };
    values.push(value);
  }
  const sum = values.reduce((s, v) => s + v, 0);
  if (choice === 'percent' && Math.abs(sum - 100) > 0.01)
    return { error: 'The default percentages must add up to 100.' };
  if (sum <= 0) return { error: 'Give someone a share in the default split.' };
  // An empty field is most likely someone forgotten (a new member), who would silently pay nothing.
  const blank = parts.find((p) => p.text.trim() === '');
  if (blank) return { error: `Set ${blank.name}’s part in the default split (0 for none).` };
  return { values };
}
