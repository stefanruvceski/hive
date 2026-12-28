import { type AliasGroup, groupIndex, pair } from './aliases';
import { latin } from './fiscal-parse';
import { localTime } from './receipt-events';
import { countsAsSpending, type ReceiptKind } from './receipt-kind';
import type { StatsReceipt } from './receipt-stats';
import { shopOf } from './shop-brands';

// Prices of everything on the receipts. Ported from hive-poc PriceBook.kt (pure, tested in
// price-book.test.ts). Items are matched by a normalized name (Latin, no diacritics, no item codes
// or unit suffixes, size and unit kept); different brands stay different products. Spellings of one
// product are only joined by hand (aliases); `suggestions` proposes, it never merges. A product sold
// both by weight and by the piece is two products: the prices cannot be compared.

/** A receipt as the price book reads it. Money is para. */
export type PriceReceipt = Pick<
  StatsReceipt,
  'status' | 'addedAt' | 'time' | 'company' | 'shop'
> & {
  id: string;
  refund: boolean;
  kind?: ReceiptKind;
  tin: string | null;
  items: readonly { name: string; quantity: number; unitPrice: number; unit: string | null }[];
};

/** One item bought: what, in which shop (company, not branch), when and for how much per unit. */
export type PricePoint = {
  key: string;
  name: string;
  shopKey: string;
  shop: string;
  /** `YYYY-MM-DD`. */
  date: string;
  unitPrice: number;
  unit: string | null;
  receiptId: string;
};

/** One shop's prices for a product (para). */
export type ShopPrice = {
  shopKey: string;
  shop: string;
  last: number;
  lastDate: string;
  min: number;
  avg: number;
  count: number;
};

/**
 * A product across every receipt. `key` is the one it is filed under, `keys` every spelling merged
 * into it, `aliases` the names it was printed as (most used first); `name` is the user's choice or
 * the most used one.
 */
export type Product = {
  key: string;
  keys: string[];
  name: string;
  named: boolean;
  aliases: string[];
  unit: string | null;
  /** Cheapest last price first; prices from long ago come after the recent ones. */
  shops: ShopPrice[];
  /** Newest first. */
  history: PricePoint[];
  count: number;
};

const CODE = /[,;]\s*\d{5,}\b|\b\d{8,}\b/g; // ",2710124500", GTINs
const UNIT_SUFFIX = /\s*\/\s*(KOM|KG|L|LIT|G|M|PAK|KUT)\b.*$/;
const VAT_MARK = /\s*\(\s*[A-ZĐŽČĆŠ]\s*\)\s*$/;
const SPACES = /\s+/g;

const fold = (s: string) =>
  s.replace(/Đ/g, 'D').replace(/đ/g, 'd').normalize('NFD').replace(/[̀-ͯ]+/g, '');

/** "EVRO PREMIJUM BMB-95,2710124500 /LIT (Ђ)" → "EVRO PREMIJUM BMB-95". */
export function displayName(raw: string): string {
  let s = (latin(raw) ?? raw).toUpperCase();
  s = s.replace(VAT_MARK, '').replace(UNIT_SUFFIX, '').replace(CODE, ' ');
  return s
    .replace(SPACES, ' ')
    .trim()
    .replace(/^[,\- ]+|[,\- ]+$/g, '');
}

/** The matching key: `displayName` without diacritics or punctuation, "2,8 %" = "2.8%", "1 L" = "1L". */
export function priceKey(raw: string): string {
  let s = fold(displayName(raw));
  s = s.replace(/(\d),(\d)/g, '$1.$2');
  s = s.replace(/[^A-Z0-9%.]/g, ' ');
  s = s.replace(/(\d)\s+(%|L|ML|G|KG|KOM)(?![A-Z0-9])/g, '$1$2');
  return s.replace(SPACES, ' ').trim();
}

type UnitClass = 'KG' | 'G' | 'L' | 'ML' | 'PIECE';

/** What a price is per; null when the receipt does not say. */
export function unitClass(unit: string | null): UnitClass | null {
  if (unit === null || unit.trim() === '') return null;
  const u = unit.trim().toUpperCase();
  if (u === 'KG' || u === 'G' || u === 'ML') return u;
  return u === 'L' || u === 'LIT' || u === 'LTR' ? 'L' : 'PIECE';
}

/** Between a product's key and its unit when one name is sold in two ways ("BANANA @KG"). */
const UNIT_MARK = ' @';

/**
 * Gives the lines of a name sold per kilo and per piece two keys. The way it was bought first keeps
 * the plain key, so merges and names the user already saved stay with it; a line without a unit
 * stays there too.
 */
function splitByUnit(points: PricePoint[]): PricePoint[] {
  const first = new Map<string, { date: string; unit: UnitClass }>();
  for (const p of points) {
    const unit = unitClass(p.unit);
    if (unit === null) continue;
    const seen = first.get(p.key);
    if (!seen || p.date < seen.date) first.set(p.key, { date: p.date, unit });
  }
  return points.map((p) => {
    const unit = unitClass(p.unit);
    const main = first.get(p.key)?.unit;
    return unit === null || main === undefined || unit === main
      ? p
      : { ...p, key: `${p.key}${UNIT_MARK}${unit}` };
  });
}

/** Caches a pure text function for one pass: the same names and shops come back on every receipt. */
function remembered<T>(compute: (text: string) => T): (text: string) => T {
  const cache = new Map<string, T>();
  return (text) => {
    const known = cache.get(text);
    if (known !== undefined) return known;
    const value = compute(text);
    cache.set(text, value);
    return value;
  };
}

/** Every priced line of the finished receipts that are really purchases (no refund, no proforma). */
export function pricePoints(
  receipts: readonly PriceReceipt[],
  shopGroups: readonly AliasGroup[] = [],
): PricePoint[] {
  const nameOf = remembered(displayName);
  const keyOf = remembered(priceKey);
  const shops = new Map<string, [string, string]>();
  const points: PricePoint[] = [];
  for (const r of receipts) {
    if (r.status !== 'ok' || r.refund || !countsAsSpending(r.kind ?? 'normal')) continue;
    const date = (r.time ?? localTime(new Date(r.addedAt))).slice(0, 10);
    const id = JSON.stringify([r.company, r.shop, r.tin]);
    const [shopKey, shop] = shops.get(id) ?? shopOf(r, shopGroups);
    shops.set(id, [shopKey, shop]);
    for (const i of r.items) {
      if (i.unitPrice <= 0 || i.name.trim() === '') continue;
      points.push({
        key: keyOf(i.name),
        name: nameOf(i.name),
        shopKey,
        shop,
        date,
        unitPrice: i.unitPrice,
        unit: i.unit?.toUpperCase() ?? null,
        receiptId: r.id,
      });
    }
  }
  return splitByUnit(points);
}

function groupBy<T>(xs: readonly T[], by: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of xs) {
    const k = by(x);
    const list = out.get(k);
    if (list) list.push(x);
    else out.set(k, [x]);
  }
  return out;
}

/** Distinct values, most frequent first (ties keep first-seen order). */
function mostUsed(xs: readonly string[]): string[] {
  const counts = new Map<string, number>();
  for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([x]) => x);
}

const DAY = 24 * 60 * 60 * 1000;
/** A price this much older than the product's newest one says little about where it is cheap today. */
const OLD_PRICE_DAYS = 90;

/** Whether `date` is too long before `newest` (both `YYYY-MM-DD`) to compare the two prices. */
export const isOldPrice = (date: string, newest: string): boolean =>
  Date.parse(newest) - Date.parse(date) > OLD_PRICE_DAYS * DAY;

/** Every product (hand merges applied), the most bought first, then the most recent. */
export function products(points: readonly PricePoint[], groups: readonly AliasGroup[]): Product[] {
  const groupsByKey = groupIndex(groups);
  const byKey = groupBy(
    points.filter((p) => p.key !== ''),
    (p) => groupsByKey.get(p.key)?.keys[0] ?? p.key,
  );
  const out: Product[] = [];
  for (const [key, ps] of byKey) {
    const history = [...ps].sort((a, b) => b.date.localeCompare(a.date));
    const shops: ShopPrice[] = [...groupBy(ps, (p) => p.shopKey).entries()].map(([shopKey, cs]) => {
      const newest = cs.reduce((a, b) => (b.date > a.date ? b : a));
      const sum = cs.reduce((n, c) => n + c.unitPrice, 0);
      return {
        shopKey,
        shop: mostUsed(cs.map((c) => c.shop))[0] ?? shopKey,
        last: newest.unitPrice,
        lastDate: newest.date,
        min: Math.min(...cs.map((c) => c.unitPrice)),
        avg: Math.round(sum / cs.length),
        count: cs.length,
      };
    });
    const newestDate = history[0]?.date ?? '';
    shops.sort(
      (a, b) =>
        Number(isOldPrice(a.lastDate, newestDate)) - Number(isOldPrice(b.lastDate, newestDate)) ||
        a.last - b.last,
    );
    const aliases = mostUsed(ps.map((p) => p.name));
    const chosen = groupsByKey.get(key)?.name ?? null;
    out.push({
      key,
      keys: [...new Set(ps.map((p) => p.key))],
      name: chosen ?? aliases[0] ?? key,
      named: chosen !== null,
      aliases,
      unit: history.find((p) => p.unit !== null)?.unit ?? null,
      shops,
      history,
      count: history.length,
    });
  }
  return out.sort(
    (a, b) =>
      b.count - a.count || (b.history[0]?.date ?? '').localeCompare(a.history[0]?.date ?? ''),
  );
}

/** A word without its Serbian ending: "JABUKE" → "JABUK", "MLEKO" → "MLEK"; short words stay whole. */
const stem = (w: string) => (w.length > 4 && !/\d/.test(w) ? w.slice(0, -1).slice(0, 7) : w);

/**
 * Search that forgives Serbian endings and scripts: every word of the query must start a word of one
 * of the product's names, its last letter left out ("jabuke" finds "JABUKA", "mleko" does not find
 * "MLEVENA KAFA"). Names with the words exactly as typed come first.
 */
export function searchProducts(all: readonly Product[], query: string): Product[] {
  const words = priceKey(query)
    .split(' ')
    .filter((w) => w !== '');
  if (words.length === 0) return [...all];
  const stems = words.map(stem);
  const exact: Product[] = [];
  const close: Product[] = [];
  for (const p of all) {
    const names = namesOf(p);
    const startsAll = (starts: readonly string[]) =>
      starts.every((s) => names.some((n) => n.startsWith(s)));
    if (startsAll(words)) exact.push(p);
    else if (startsAll(stems)) close.push(p);
  }
  return [...exact, ...close];
}

/** The words of a product's names, worked out once per product: every key press searches them all. */
const nameWords = new WeakMap<Product, string[]>();
function namesOf(p: Product): string[] {
  const known = nameWords.get(p);
  if (known) return known;
  const words = [...new Set([...p.keys, priceKey(p.name)].flatMap((k) => k.split(' ')))];
  nameWords.set(p, words);
  return words;
}

const tokens = (k: string) => k.split(' ').filter((t) => t !== '' && !t.startsWith('@'));
/** The unit a key was split off for (see `splitByUnit`). */
const unitMark = (k: string) => k.split(UNIT_MARK)[1] ?? null;
const numbers = (k: string) => new Set(tokens(k).filter((t) => /\d/.test(t)));
const wordsOf = (k: string) => tokens(k).filter((t) => !/\d/.test(t) && t.length > 1);
const sameSet = (a: Set<string>, b: Set<string>) =>
  a.size === b.size && [...a].every((x) => b.has(x));

/** Letter trigrams of each word and of each pair of neighbours joined ("Z BREGOV" ~ "ZBREGOV"). */
function grams(k: string): Set<string> {
  const ws = tokens(k).filter((t) => !/\d/.test(t));
  const parts = [...ws, ...ws.slice(1).map((w, i) => (ws[i] ?? '') + w)];
  const out = new Set<string>();
  for (const w of parts) {
    if (w.length < 3) out.add(w);
    else for (let i = 0; i + 3 <= w.length; i++) out.add(w.slice(i, i + 3));
  }
  return out;
}

function similarity(a: string, b: string): number {
  const ga = grams(a);
  const gb = grams(b);
  if (ga.size === 0 || gb.size === 0) return 0;
  let shared = 0;
  for (const g of ga) if (gb.has(g)) shared += 1;
  return (2 * shared) / (ga.size + gb.size);
}

/**
 * Products that may be `p` spelled differently: exactly the same numbers (2.8%, 1L…) and nearly the
 * same words, so another brand (K PLUS vs Z BREGOV) or size never shows up. Pairs in `notSame` are
 * skipped. Best first.
 */
export function suggestions(
  p: Product,
  all: readonly Product[],
  notSame: readonly string[],
  limit = 3,
): Product[] {
  const different = new Set(notSame);
  const scored: [Product, number][] = [];
  for (const o of all) {
    if (o.key === p.key || o.keys.some((k) => p.keys.includes(k))) continue;
    if (p.keys.some((a) => o.keys.some((b) => different.has(pair(a, b))))) continue;
    let best = 0;
    for (const a of p.keys)
      for (const b of o.keys)
        // Per kilo and per piece is a split made on purpose, not two spellings.
        if (unitMark(a) === unitMark(b) && sameSet(numbers(a), numbers(b)) && wordsOf(a).length > 0)
          best = Math.max(best, similarity(a, b));
    if (best >= 0.6) scored.push([o, best]);
  }
  return scored
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([o]) => o);
}
