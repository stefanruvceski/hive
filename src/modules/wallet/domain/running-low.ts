// What is probably running out at home, from how often it was bought. Pure: products come from the
// price book. Tested in running-low.test.ts.
import { type Product } from './price-book';

export type RunningLow = {
  product: Product;
  /** Days between two purchases, the usual (median) one. */
  every: number;
  /** Days since the last purchase. */
  since: number;
  /** The cheapest shop lately, and its last price for one unit (para). */
  shop: string;
  price: number;
};

/** Fewer purchases than this say nothing about a habit. */
const MIN_DAYS_BOUGHT = 4;
/** Bought more often than this it is always at hand, less often it is not groceries. */
const EVERY = { from: 2, to: 75 };
/** Shown a little before the usual day, so it makes the next trip to the shop. */
const SOON = 0.8;
/** After this many usual gaps the user has moved on, not run out. */
const GIVEN_UP = 3;
/** The usual gap must hold for most purchases: half of them within this share of it. */
const REGULAR = 0.5;
/** Bags and packaging come with the shopping, nobody runs out of them. */
const NOT_GROCERIES = /^(KESA|KESE|TREGERICA|AMBALAZA|POVRATNA)\b/;

const DAY = 24 * 60 * 60 * 1000;
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY);

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const high = sorted[middle] ?? 0;
  return sorted.length % 2 === 1 ? high : ((sorted[middle - 1] ?? 0) + high) / 2;
}

/** Bought regularly and due again by `today`, the most overdue first. */
export function runningLow(products: readonly Product[], today: string): RunningLow[] {
  const low = products.flatMap((product): RunningLow[] => {
    if (NOT_GROCERIES.test(product.key)) return [];
    // Two receipts of one day are one shopping; the last ones say what is usual now.
    const days = [...new Set(product.history.map((point) => point.date))]
      .filter((date) => date <= today)
      .sort()
      .slice(-12);
    const last = days.at(-1);
    const cheapest = product.shops[0];
    if (days.length < MIN_DAYS_BOUGHT || last === undefined || !cheapest) return [];
    const gaps = days.slice(1).map((day, index) => daysBetween(days[index] ?? day, day));
    const every = median(gaps);
    if (every < EVERY.from || every > EVERY.to) return [];
    if (median(gaps.map((gap) => Math.abs(gap - every))) > every * REGULAR) return [];
    const since = daysBetween(last, today);
    if (since < every * SOON || since > every * GIVEN_UP) return [];
    return [
      { product, every: Math.round(every), since, shop: cheapest.shop, price: cheapest.last },
    ];
  });
  return low.sort((a, b) => b.since / b.every - a.since / a.every);
}

export type ShopList = { shop: string; items: RunningLow[] };

/** The same by the shop where each is cheapest, the shop with the most to buy first. */
export function byShop(low: readonly RunningLow[]): ShopList[] {
  const lists = new Map<string, RunningLow[]>();
  for (const item of low) {
    const list = lists.get(item.shop);
    if (list) list.push(item);
    else lists.set(item.shop, [item]);
  }
  return [...lists]
    .map(([shop, items]) => ({ shop, items }))
    .sort((a, b) => b.items.length - a.items.length);
}

/** The list as a message: one shop after another. */
export const listText = (lists: readonly ShopList[]): string =>
  lists
    .map(({ shop, items }) => [shop, ...items.map(({ product }) => `- ${product.name}`)].join('\n'))
    .join('\n\n');
