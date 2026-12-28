// Readable names for what fiscal receipts print, and one product for its many spellings: what Claude
// is asked, and how its answer is read. Pure. Nothing in the answer is trusted before it is checked
// here, and nothing is saved before the user has seen it. Tested in clear-names.test.ts.
import { answerFormat, claudeMessage, readClaudeJson } from '@/utils/claude-answer';
import { objects, text } from '@/utils/json';

import { pair } from './aliases';
import { priceKey, type Product, unitClass } from './price-book';

export type NamesBook = { products: readonly Product[]; notSame: readonly string[] };

/** How many products one question is about: the answer has to fit in one copy and paste. */
export const ASKED_AT_ONCE = 100;

/** Every product still called what the receipt prints, the most bought first; `skipped` are keys. */
export const toName = (
  { products }: Pick<NamesBook, 'products'>,
  skipped: ReadonlySet<string> = new Set(),
): Product[] => products.filter((product) => !product.named && !skipped.has(product.key));

// ---------------------------------------------------------------- the question

const instructions =
  'You know what is sold in shops in Serbia and how fiscal receipts there shorten its names. You ' +
  'give products readable names. The answer is read by an app, so follow the answer format exactly.';

/** "JOG.MOJA KR.2.8%1KG | KOM | Idea, Maxi": never a price, a date or how often it was bought. */
function productLine({ key, keys, unit, shops }: Product): string {
  const others = keys.filter((other) => other !== key);
  return [
    key,
    others.length > 0 && `also ${others.join(' and ')}`,
    unit,
    [...new Set(shops.map(({ shop }) => shop))].sort().slice(0, 3).join(', '),
  ]
    .filter(Boolean)
    .join(' | ');
}

/** The pairs the user keeps apart that `asked` could bring together again. */
function apartLines({ products, notSame }: NamesBook, asked: readonly Product[]): string[] {
  const all = new Set(products.flatMap((product) => product.keys));
  const mine = new Set(asked.flatMap((product) => product.keys));
  return notSame.flatMap((marked) => {
    const [a = '', b = ''] = marked.split('|');
    return all.has(a) && all.has(b) && (mine.has(a) || mine.has(b)) ? [`${a} | ${b}`] : [];
  });
}

/** Asks about the first hundred of `waiting`; the next question is about the rest. */
export function clearNamesMessage(book: NamesBook, waiting: readonly Product[]): string {
  const asked = waiting.slice(0, ASKED_AT_ONCE);
  const named = book.products.filter((product) => product.named);
  const apart = apartLines(book, asked);
  const example = [
    { name: 'Kefir Imlek 2,8% 1 l', from: ['KEF.IMLEK 2.8%1L', 'KEFIR IMLEK 2.8% 1L'] },
    { name: 'Toalet papir Perfex 10/1', from: ['TOAL.PAP.PERFEX 10 1'] },
  ];
  return claudeMessage(
    instructions,
    [
      'WHAT I WANT',
      'Give every product under TO NAME a name I can read, and put the spellings of one product together.',
      '',
      'RULES',
      '- Write names in Serbian, in Latin script with č, ć, š, ž and đ, in sentence case: what it is, the brand, the kind, then the size, like "Jogurt Moja kravica 2,8% 1 kg".',
      '- Write out the abbreviations. When you are not sure what one means, keep it as it is printed; never guess.',
      '- Keep the size, the percentage and the number of pieces as they are printed. Never add one that is not there.',
      '- A pack is written with a space here: "10 1" is 10/1.',
      '- One entry is one product. Its "from" lists every key that is this product, copied exactly from the start of the line.',
      '- Put two keys together only when the brand, the kind, the size and the percentage are the same. When you are not sure, keep them apart.',
      '- Never put together what is sold per KG with what is sold per piece (KOM).',
      '- Every key under TO NAME is in exactly one entry.',
      named.length > 0 &&
        '- When a product under TO NAME is the same as one under HAS A NAME, put both keys in one entry. The name it has stays. Leave the others under HAS A NAME out.',
      '',
      'TO NAME (key | sold by | shops)',
      ...asked.map(productLine),
      ...(named.length > 0
        ? ['', 'HAS A NAME (key | name)', ...named.map(({ key, name }) => `${key} | ${name}`)]
        : []),
      ...(apart.length > 0 ? ['', 'NOT THE SAME (never together)', ...apart] : []),
      '',
      ...answerFormat({ products: example }, 'These two are only an example.'),
    ]
      .filter((line) => line !== false)
      .join('\n'),
  );
}

// ---------------------------------------------------------------- the answer

/** Why two spellings may not be one product: their sizes differ, or their prices are far apart. */
export type Check = 'size' | 'price';

export type ClearName = {
  /** The product it is filed under. */
  key: string;
  name: string;
  /** Every product that becomes this one, `key` first. */
  keys: string[];
  /** What the receipts print, the most used first. */
  printed: string[];
  /** Set when the user should look before joining them. */
  check: Check | null;
};

export type ReadNames =
  | { ok: true; names: ClearName[]; /** Keys Hive does not have. */ unknown: string[] }
  | { ok: false; message: string };

const MAX_NAME = 80;
/** Prices of one product differ between shops and over the years, but hardly more than this. */
const FAR_APART = 2;

const tidy = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME).trim();

type Measure = '%' | 'g' | 'ml' | 'number';
const UNITS: Readonly<Record<string, readonly [Measure, number]>> = {
  '%': ['%', 1],
  KG: ['g', 1000],
  G: ['g', 1],
  GR: ['g', 1],
  L: ['ml', 1000],
  LIT: ['ml', 1000],
  DL: ['ml', 100],
  CL: ['ml', 10],
  ML: ['ml', 1],
};
// A number with its unit, also stuck to the next one ("2.8%1KG"); not one inside a word ("A4B").
const AMOUNT = /(\d+(?:\.\d+)?)(?!\.?\d)\s*(%|KG|GR|G|ML|CL|DL|LIT|L|KOM)?(?![A-Z])/g;

/** A pack, "10/1" on the receipt and "10 1" in a key, is ten pieces. */
const PACK = /(?<!\d\.?)(\d+) 1(?![\d.%A-Z])/g;

/** "JOG.MOJA KR.2.8%1KG" → 2.8 % and 1000 g; a number without a unit is only a number ("BMB 95"). */
function amountsIn(key: string): Map<Measure, Set<number>> {
  const found = new Map<Measure, Set<number>>();
  // Without the mark a key gets when one name is sold in two ways.
  const plain = (key.split(' @')[0] ?? '').replace(PACK, '$1');
  for (const [, value, unit = ''] of plain.matchAll(AMOUNT)) {
    const [measure, factor] = UNITS[unit] ?? (['number', 1] as const);
    const amount = Math.round(Number(value) * factor * 1000);
    found.set(measure, (found.get(measure) ?? new Set()).add(amount));
  }
  return found;
}

/** Both say how much, and not the same. A size only one of them prints says nothing. */
function sizesDiffer(a: string, b: string): boolean {
  const other = amountsIn(b);
  return [...amountsIn(a)].some(([measure, amounts]) => {
    const theirs = other.get(measure);
    return (
      theirs !== undefined &&
      (theirs.size !== amounts.size || [...amounts].some((amount) => !theirs.has(amount)))
    );
  });
}

const lastPrice = (product: Product) => product.history[0]?.unitPrice ?? 0;

function checkOf(products: readonly Product[]): Check | null {
  const pairs = products.flatMap((a, index) =>
    products.slice(index + 1).map((b) => [a, b] as const),
  );
  if (pairs.some(([a, b]) => a.keys.some((x) => b.keys.some((y) => sizesDiffer(x, y))))) {
    return 'size';
  }
  const prices = products.map(lastPrice);
  return Math.max(...prices) > FAR_APART * Math.min(...prices) ? 'price' : null;
}

/** Whether `product` may ever become one with `others`; a product's own name is the user's. */
function mayJoin(product: Product, others: readonly Product[], notSame: ReadonlySet<string>) {
  const sold = unitClass(product.unit);
  return others.every((other) => {
    const theirs = unitClass(other.unit);
    return (
      !(product.named && other.named) &&
      (sold === null || theirs === null || sold === theirs) &&
      !product.keys.some((a) => other.keys.some((b) => notSame.has(pair(a, b))))
    );
  });
}

/** The keys of an entry; one key alone also counts as a list. */
const keysIn = (from: unknown): string[] =>
  (Array.isArray(from) ? from : [from]).flatMap((key) => text(key)?.trim() ?? []);

export function readClearNames(answer: string, book: NamesBook): ReadNames {
  const found = readClaudeJson(
    answer,
    'There are no names in this answer. Copy Claude’s whole answer and paste it here.',
  );
  if (!found.ok) return found;
  const byKey = new Map(book.products.flatMap((p) => [p.key, ...p.keys].map((key) => [key, p])));
  const bySpelling = new Map(
    book.products.flatMap((p) => [p.key, ...p.keys].map((key) => [priceKey(key), p])),
  );
  const place = new Map(book.products.map((product, index) => [product, index]));
  const notSame = new Set(book.notSame);
  const used = new Set<Product>();
  const names: ClearName[] = [];
  const unknown: string[] = [];
  let named = false;
  for (const entry of objects(found.json['products'])) {
    const listed = new Set<Product>();
    for (const key of keysIn(entry['from'])) {
      const product = byKey.get(key) ?? bySpelling.get(priceKey(key));
      if (product) listed.add(product);
      else if (!unknown.includes(key)) unknown.push(key);
    }
    named ||= [...listed].some((product) => product.named);
    // The one that has a name first, then the one bought most: the others are filed under it.
    const products = [...listed]
      .filter((product) => !used.has(product))
      .sort(
        (a, b) => Number(b.named) - Number(a.named) || (place.get(a) ?? 0) - (place.get(b) ?? 0),
      )
      .reduce<Product[]>(
        (joined, product) => (mayJoin(product, joined, notSame) ? [...joined, product] : joined),
        [],
      );
    const [first, ...others] = products;
    if (!first || (first.named && others.length === 0)) continue;
    const name = first.named ? first.name : tidy(text(entry['name']) ?? '');
    if (name === '') continue;
    for (const product of products) used.add(product);
    names.push({
      key: first.key,
      name,
      keys: products.map((product) => product.key),
      printed: [...new Set(products.flatMap((product) => product.aliases))],
      check: checkOf(products),
    });
  }
  if (names.length > 0) return { ok: true, names, unknown };
  return {
    ok: false,
    message: named
      ? 'There is nothing new in this answer: its products already have their names.'
      : 'Hive can’t use any name in this answer. Ask Claude to copy the keys exactly as they are in the list.',
  };
}
