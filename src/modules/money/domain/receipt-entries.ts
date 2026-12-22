// Pure Money logic: what a Wallet receipt event turns into (one expense per item) and how an update
// is applied to the entries already made. The database part is data/receipt-import.ts.
// Tested in receipt-entries.test.ts.

import type { HiveEvent } from '@/lib/events';
import { isFuelName } from '@/utils/fuel';
import { normalizeSearch } from '@/utils/search-text';

import type { Space } from '../data/schema';

/** One Money entry wanted for a receipt line. Amounts are para (RSD minor units). */
export type ReceiptEntry = {
  sourceRef: string;
  /** Negative for a refund. */
  amountMinor: number;
  /** `YYYY-MM-DD`. */
  date: string;
  note: string;
  /** The business the receipt is for; null = Private. */
  pib: string | null;
  shop: string;
  /** The item's printed name. */
  name: string;
  /** The shop's PIB and the company as printed; null on events from before they were sent. */
  shopPib: string | null;
  company: string | null;
  /** The part of the total no line explains; filed under "Other". Absent on a line of the receipt. */
  rest?: true;
};

export type ReceiptPlan = { receiptId: string; entries: ReceiptEntry[] };

export const sourceRefOf = (receiptId: string, line: number) => `wallet:${receiptId}:${line}`;

/** The receipt an entry was made from, or null when it was not made from one. */
export function receiptIdOf(sourceRef: string | null): string | null {
  const match = /^wallet:(.+):\d+$/.exec(sourceRef ?? '');
  return match?.[1] ?? null;
}

// A shop's own category, per category list (a business and Private file the same shop differently).
// `money_shop_categories` is keyed by the PIB for Private, and by a prefixed text otherwise.

/** The key of a shop's category by its PIB. */
export const shopTinKey = (tin: string, space: Space): string =>
  space === 'private' ? tin : `${space}:${tin}`;

/** The key by its name, for shops whose PIB no receipt told. */
export const shopNameKey = (shop: string, space: Space): string =>
  `${space}:name:${normalizeSearch(shop)}`;

/** Where the PIB key last seen with a shop's name is kept, since an entry stores only the name. */
export const shopPrefKey = (shop: string, space: Space): string =>
  `shop-tin:${space}:${normalizeSearch(shop)}`;

/**
 * The Belgrade calendar day of a receipt time. Printed times are already Belgrade local
 * (`YYYY-MM-DDTHH:mm:ss`); a time with a zone (`…Z`, `+01:00`) is converted first.
 */
export function belgradeDate(issuedAt: string): string {
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(issuedAt)) return issuedAt.slice(0, 10);
  const time = new Date(issuedAt);
  if (Number.isNaN(time.getTime())) return issuedAt.slice(0, 10);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Belgrade',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(time);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** The line number of the entry for what the lines do not add up to; far above any printed line. */
export const restLine = 100_000;

/** Below one dinar a difference is rounding of the printed lines, not a missing item. */
const smallestRest = 100;

/**
 * What the entries of a receipt event should be: all of its lines, or none after a delete. The
 * entries always add up to the total that was paid: a receipt whose items could not be read becomes
 * one entry for the total, and a difference between the lines and the total gets an entry of its own.
 */
export function planEvent(event: HiveEvent): ReceiptPlan {
  if (event.type === 'receipt.deleted') return { receiptId: event.payload.receiptId, entries: [] };
  const p = event.payload;
  // Older events have no refund flag: a negative total is a refund.
  const refund = p.refund ?? p.total < 0;
  const common = {
    date: belgradeDate(p.issuedAt),
    note: p.shop,
    pib: p.pib,
    shop: p.shop,
    shopPib: p.shopPib ?? null,
    company: p.company ?? null,
  };
  // The line number the receipt gave the item (older events: its index), so deleting a line never
  // moves another line's entry.
  const entries: ReceiptEntry[] = p.items.map((item, index) => ({
    ...common,
    sourceRef: sourceRefOf(p.receiptId, item.line ?? index),
    amountMinor: refund ? -Math.abs(item.total) : item.total,
    name: item.name,
  }));
  const total = refund ? -Math.abs(p.total) : p.total;
  const rest = total - entries.reduce((sum, entry) => sum + entry.amountMinor, 0);
  const whole = entries.length === 0;
  if (whole ? rest !== 0 : Math.abs(rest) >= smallestRest) {
    entries.push({
      ...common,
      sourceRef: sourceRefOf(p.receiptId, restLine),
      amountMinor: rest,
      name: '',
      // The total of a whole receipt is filed by its shop, like any line.
      ...(whole ? {} : { rest: true as const }),
    });
  }
  return { receiptId: p.receiptId, entries };
}

/** What to write so the existing entries match `wanted`: every wanted line, and drop the rest. */
export function reconcile(
  existing: readonly { id: string; sourceRef: string | null }[],
  wanted: readonly ReceiptEntry[],
): { upsert: ReceiptEntry[]; remove: string[] } {
  const keep = new Set(wanted.map((e) => e.sourceRef));
  return {
    upsert: [...wanted],
    remove: existing.filter((e) => !e.sourceRef || !keep.has(e.sourceRef)).map((e) => e.id),
  };
}

const FUEL = /\b(NIS|NAFTNA|LUKOIL|OMV|MOL|CORAL|GAZPROM|EKO)\b/i;
const GROCERY = /\b(LIDL|MAXI|DELHAIZE|IDEA|MERCATOR|RODA|UNIVEREXPORT|TEMPO|METRO|AMAN)\b/i;
// Companies known by the shop's PIB (the first thing a receipt is matched on).
const KNOWN_PIBS: Readonly<Record<string, 'fuel' | 'grocery'>> = { '104052135': 'fuel' };

/** The name of the category a receipt's shop goes to in `space`; only chains Money knows get one. */
export function categoryNameFor(shop: string, space: Space): string {
  if (FUEL.test(shop)) return space === 'business' ? 'Fuel' : 'Transport';
  if (GROCERY.test(shop)) return space === 'business' ? 'Supplies' : 'Food';
  return 'Other';
}

/**
 * The category name for one receipt line: the shop's PIB first, then the shop or company name,
 * then what the line itself is (fuel on a receipt from a shop Money does not know).
 */
export function categoryNameForEntry(
  e: Pick<ReceiptEntry, 'shop' | 'shopPib' | 'company' | 'name' | 'rest'>,
  space: Space,
): string {
  if (e.rest) return 'Other';
  const known = e.shopPib ? KNOWN_PIBS[e.shopPib] : undefined;
  const fuel = space === 'business' ? 'Fuel' : 'Transport';
  const food = space === 'business' ? 'Supplies' : 'Food';
  if (known === 'fuel') return fuel;
  if (known === 'grocery') return food;
  const byShop = categoryNameFor(`${e.company ?? ''} ${e.shop}`, space);
  if (byShop !== 'Other') return byShop;
  return isFuelName(e.name) ? fuel : 'Other';
}
