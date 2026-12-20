// Pure Split logic behind the expense form: field text ↔ stored values. Tested in expense-form.test.ts.

import { normalizeDecimal } from '@/utils/amount';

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

const minorText = (minor: number): string => {
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  return abs % 100 === 0
    ? `${sign}${abs / 100}`
    : `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
};

/** The per-person field text for a method from stored values (editing an expense). */
export function valuesToInputs(method: SplitMethod, values: Readonly<Record<string, number>>) {
  const out: Record<string, string> = {};
  for (const [id, v] of Object.entries(values)) {
    out[id] = method === 'exact' || method === 'adjust' ? minorText(v) : String(v);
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
