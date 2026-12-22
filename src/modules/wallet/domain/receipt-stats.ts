import { formatPrinted } from '@/utils/amount';
import { isFuelName } from '@/utils/fuel';
import { normalizeSearch } from '@/utils/search-text';

import type { AliasGroup } from './aliases';
import { latin } from './fiscal-parse';
import { localTime } from './receipt-events';
import { countsAsSpending, type ReceiptKind } from './receipt-kind';
import { shopOf } from './shop-brands';

// Totals, grouping and search for the Receipts tab (pure, unit tested). Ported from hive-poc
// ReceiptStats.kt. Money is in minor units (para); `time` is Belgrade local time.

export type StatsItem = { name: string; quantity: number; unitPrice: number; total: number };

export type StatsReceipt = {
  status: 'pending' | 'ok' | 'failed';
  /** Epoch milliseconds the receipt was scanned. */
  addedAt: number;
  time: string | null;
  total: number | null;
  shop: string | null;
  company: string | null;
  address: string | null;
  city: string | null;
  note: string;
  invoiceNumber: string | null;
  /** Missing = an ordinary receipt. */
  kind?: ReceiptKind;
  items: readonly StatsItem[];
};

export type Fuel = { liters: number; pricePerLiter: number; amount: number; name: string };

export const isFuel = (item: StatsItem) => isFuelName(latin(item.name) ?? item.name);

/** The fuel on a receipt (all fuel lines together), or null when there is none. */
export function fuel(r: Pick<StatsReceipt, 'items'>): Fuel | null {
  const lines = r.items.filter((i) => isFuel(i) && i.quantity > 0);
  if (lines.length === 0) return null;
  const liters = lines.reduce((sum, i) => sum + i.quantity, 0);
  const amount = lines.reduce((sum, i) => sum + i.total, 0);
  const biggest = lines.reduce((a, b) => (b.total > a.total ? b : a));
  return { liters, pricePerLiter: liters > 0 ? amount / liters : 0, amount, name: biggest.name };
}

/** When the receipt was issued, else when it was scanned: both in local time, like a printed one. */
const sortKey = (r: Pick<StatsReceipt, 'time' | 'addedAt'>) =>
  r.time ?? localTime(new Date(r.addedAt));

/** The day a receipt is for, `YYYY-MM-DD`. */
export const receiptDate = (r: Pick<StatsReceipt, 'time' | 'addedAt'>) => sortKey(r).slice(0, 10);

/** Newest first; receipts still waiting for their details sort by when they were scanned. */
export function sortReceipts<T extends Pick<StatsReceipt, 'time' | 'addedAt'>>(
  rs: readonly T[],
): T[] {
  return rs
    .map((r) => ({ r, key: sortKey(r) }))
    .sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0))
    .map(({ r }) => r);
}

/** Money spent (refunds subtract): only receipts that were read, no proforma, copy or training. */
export const totalOf = (rs: readonly Pick<StatsReceipt, 'status' | 'total' | 'kind'>[]) =>
  rs
    .filter((r) => r.status === 'ok' && countsAsSpending(r.kind ?? 'normal'))
    .reduce((sum, r) => sum + (r.total ?? 0), 0);

/** Receipts grouped by month (`YYYY-MM`), newest month first. */
export function byMonth<T extends Pick<StatsReceipt, 'time' | 'addedAt'>>(
  rs: readonly T[],
): { month: string; receipts: T[] }[] {
  const groups: { month: string; receipts: T[] }[] = [];
  for (const r of sortReceipts(rs)) {
    const month = receiptDate(r).slice(0, 7);
    const last = groups[groups.length - 1];
    if (last?.month === month) last.receipts.push(r);
    else groups.push({ month, receipts: [r] });
  }
  return groups;
}

/** The shop's name as people say it. */
export const titleOf = (r: Pick<StatsReceipt, 'shop' | 'company'>) =>
  r.shop ?? r.company ?? 'Receipt';

type SearchReceipt = Omit<StatsReceipt, 'items'> & {
  tin?: string | null;
  items: readonly { name: string }[];
};

/** Between the fields of a prepared text, so a query never matches across two of them. */
const FIELD = '\n';
/** Each receipt's searchable text, prepared once: normalizing every item on every key was slow. */
const prepared = new WeakMap<object, { groups: readonly AliasGroup[]; text: string }>();

function searchText(r: SearchReceipt, groups: readonly AliasGroup[]): string {
  const known = prepared.get(r);
  if (known?.groups === groups) return known.text;
  const text = [
    shopOf(r, groups)[1],
    titleOf(r),
    r.shop,
    r.company,
    r.address,
    r.city,
    r.note,
    r.invoiceNumber,
    ...r.items.map((i) => i.name),
  ]
    .map((field) => normalizeSearch(field ?? ''))
    .join(FIELD);
  prepared.set(r, { groups, text });
  return text;
}

const noGroups: readonly AliasGroup[] = [];

/** Free-text search over shop, company, address, items and note; Cyrillic input matches Latin text. */
export function searchReceipts<T extends SearchReceipt>(
  rs: readonly T[],
  query: string,
  groups: readonly AliasGroup[] = noGroups,
): T[] {
  const q = normalizeSearch(query);
  if (q === '') return [...rs];
  return rs.filter((r) => searchText(r, groups).includes(q));
}

/** "8.379,98" from minor units: receipts show amounts as the tax office prints them. */
export const formatAmount = formatPrinted;

/** "40,00 L" */
export const formatLiters = (liters: number) => `${formatAmount(Math.round(liters * 100))} L`;
