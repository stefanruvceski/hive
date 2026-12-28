import { type AliasGroup, applyNames, merge, pair, rename } from './aliases';
import {
  ASKED_AT_ONCE,
  clearNamesMessage,
  type NamesBook,
  readClearNames,
  toName,
} from './clear-names';
import { type PriceReceipt, pricePoints, products } from './price-book';

type Line = [name: string, unitPrice: number, unit?: string];

const receipt = (id: number, lines: Line[], company = 'Delhaize Serbia doo'): PriceReceipt => ({
  id: String(id),
  status: 'ok',
  refund: false,
  company,
  shop: '101-Maxi Bulevar',
  tin: '100000001',
  time: `2026-10-${String((id % 28) + 1).padStart(2, '0')}T10:00:00`,
  addedAt: 1,
  items: lines.map(([name, unitPrice, unit]) => ({
    name,
    quantity: 1,
    unitPrice,
    unit: unit ?? 'KOM',
  })),
});

const book = (
  receipts: readonly PriceReceipt[],
  groups: readonly AliasGroup[] = [],
  notSame: string[] = [],
): NamesBook => ({ products: products(pricePoints(receipts), groups), notSame });

const answer = (...entries: [name: string, ...from: string[]][]) =>
  JSON.stringify({ products: entries.map(([name, ...from]) => ({ name, from })) });

const names = (text: string, from: NamesBook) => {
  const read = readClearNames(text, from);
  if (!read.ok) throw new Error(read.message);
  return read;
};

const SHORT = 'JOG.MOJA KR.2.8%1KG';
const LONG = 'JOGURT MOJA KRAVICA 2.8% 1KG';
const yogurts = [
  receipt(1, [[SHORT, 18900]]),
  receipt(2, [
    ['JOGURT MOJA KRAVICA 2,8% 1KG/KOM (Е)', 19900],
    ['HLEB', 7000],
  ]),
  receipt(3, [[SHORT, 18900]], 'Mercator-S doo'),
];
const clear = 'Jogurt Moja kravica 2,8% 1 kg';

describe('the question', () => {
  it('has the names, how they are sold and where, and nothing about money or time', () => {
    const message = clearNamesMessage(book(yogurts), toName(book(yogurts)));
    expect(message).toContain(`${SHORT} | KOM | Idea, Maxi`);
    expect(message).toContain(`${LONG} | KOM | Maxi`);
    // Prices as printed or in para, the day, the shop's tax number and branch.
    expect(message).not.toMatch(/189|199|7000|2026|10-0|100000001|Bulevar/);
  });

  it('shows an answer that the app itself can read', () => {
    const message = clearNamesMessage(book(yogurts), toName(book(yogurts)));
    expect(readClearNames(message.slice(message.indexOf('```json')), book(yogurts))).toMatchObject({
      ok: false,
      message: expect.stringContaining('can’t use any name'),
    });
  });

  it('asks for the most bought first, a hundred at once, without what has a name or was left out', () => {
    const many = Array.from({ length: ASKED_AT_ONCE + 20 }, (_, i): Line => [
      `ARTIKAL A${i}X`,
      100,
    ]);
    const all = book([receipt(1, many), receipt(2, [['ARTIKAL A110X', 100]])]);
    const waiting = toName(all);
    expect(waiting).toHaveLength(ASKED_AT_ONCE + 20);
    expect(waiting[0]?.key).toBe('ARTIKAL A110X');
    expect(clearNamesMessage(all, waiting).match(/ARTIKAL A\d+X/g)).toHaveLength(ASKED_AT_ONCE);

    const named = book([receipt(1, many)], rename([], 'ARTIKAL A0X', 'Prvi'));
    const next = toName(named, new Set(['ARTIKAL A1X'])).map((product) => product.key);
    expect(next).toHaveLength(ASKED_AT_ONCE + 18);
    expect(next).not.toContain('ARTIKAL A0X');
    expect(next).not.toContain('ARTIKAL A1X');
  });

  it('tells which products have a name already, and which are not the same', () => {
    const groups = rename([], LONG, clear);
    const known = book(yogurts, groups, [pair(SHORT, 'HLEB'), 'SIR|KAJMAK']);
    const message = clearNamesMessage(known, toName(known));
    expect(message).toContain(`${LONG} | ${clear}`);
    expect(message).toContain(pair(SHORT, 'HLEB').replace('|', ' | '));
    expect(message).not.toContain('KAJMAK');
    expect(clearNamesMessage(book(yogurts), toName(book(yogurts)))).not.toContain('NOT THE SAME');
  });
});

describe('the answer', () => {
  it('names products and joins spellings under the one bought most', () => {
    const read = names(answer([clear, LONG, SHORT], ['Hleb', 'HLEB']), book(yogurts));
    expect(read).toEqual({
      ok: true,
      names: [
        {
          key: SHORT,
          name: clear,
          keys: [SHORT, LONG],
          printed: [SHORT, 'JOGURT MOJA KRAVICA 2,8% 1KG'],
          check: null,
        },
        { key: 'HLEB', name: 'Hleb', keys: ['HLEB'], printed: ['HLEB'], check: null },
      ],
      unknown: [],
    });
  });

  it('gives new receipts with an old spelling the same product', () => {
    const { names: read } = names(answer([clear, SHORT, LONG]), book(yogurts));
    const groups = applyNames([], read);
    const later = book([...yogurts, receipt(9, [[LONG, 20900]])], groups);
    expect(later.products[0]).toMatchObject({ name: clear, count: 4 });
    expect(later.products).toHaveLength(2);
  });

  it('finds a product by a key written a little differently, and one name given alone', () => {
    const text = `{"products": [{"name": "Jogurt", "from": "jogurt moja kravica 2,8 % 1 kg"}]}`;
    expect(names(text, book(yogurts)).names).toMatchObject([{ key: LONG, name: 'Jogurt' }]);
  });

  it('leaves out what Hive does not have, doubles, and names with nothing in them', () => {
    const read = names(
      answer(['Hleb', 'HLEB', 'HLEB'], ['Opet hleb', 'HLEB'], ['Mleko', 'MLEKO'], ['  ', SHORT]),
      book(yogurts),
    );
    expect(read.names.map(({ name, keys }) => [name, keys])).toEqual([['Hleb', ['HLEB']]]);
    expect(read.unknown).toEqual(['MLEKO']);
  });

  it('tidies a name and keeps it short', () => {
    const [name] = names(answer([`  Hleb \n ${'beli '.repeat(40)}`, 'HLEB']), book(yogurts)).names;
    expect(name?.name).toMatch(/^Hleb beli beli/);
    expect(name?.name.length).toBeLessThanOrEqual(80);
  });

  it('never changes a name the user chose; a new spelling joins it', () => {
    const mine = book(yogurts, rename([], LONG, 'Moj jogurt'));
    expect(names(answer([clear, SHORT, LONG], ['Hleb', 'HLEB']), mine).names[0]).toMatchObject({
      key: LONG,
      name: 'Moj jogurt',
      keys: [LONG, SHORT],
    });
    expect(readClearNames(answer([clear, LONG]), mine)).toMatchObject({
      ok: false,
      message: expect.stringContaining('already'),
    });
  });

  it('never joins two products that both have a name', () => {
    const both = book(yogurts, rename(rename([], LONG, 'Jedan'), 'HLEB', 'Drugi'));
    expect(names(answer([clear, SHORT, LONG, 'HLEB']), both).names).toMatchObject([
      { name: 'Jedan', keys: [LONG, SHORT] },
    ]);
  });

  it('never joins per kilo with per piece, nor what the user said is not the same', () => {
    const fruit = book([
      receipt(1, [['BANANA', 15900, 'KG']]),
      receipt(3, [['BANANA', 15900, 'KG']]),
      receipt(2, [
        ['BANANA', 3500, 'KOM'],
        ['BANANE', 16900, 'KG'],
      ]),
    ]);
    const joined = names(answer(['Banana', 'BANANA', 'BANANA @PIECE', 'BANANE']), fruit).names;
    expect(joined).toMatchObject([{ keys: ['BANANA', 'BANANE'] }]);

    const apart = book(yogurts, [], [pair(SHORT, LONG)]);
    expect(names(answer([clear, SHORT, LONG]), apart).names).toMatchObject([{ keys: [SHORT] }]);
  });

  it('keeps what was merged by hand together', () => {
    const merged = book(yogurts, merge([], LONG, SHORT));
    const [name] = names(answer([clear, SHORT]), merged).names;
    expect(name).toMatchObject({ key: LONG, keys: [LONG], check: null });
    expect(name?.printed).toHaveLength(2);
  });

  it.each([
    ['JOG.MOJA KR.2.8%1KG', 'JOG.MOJA KR.1.5%1KG', 'size'],
    ['COCA COLA 0.5L', 'COCA COLA 1.5L', 'size'],
    ['BMB-95', 'BMB-98', 'size'],
    ['COCA COLA 0,5L', 'COCA COLA 500ML', null],
    ['SECER 1KG', 'ŠEĆER KRISTAL 1000GR', null],
    ['MLEKO MOJA KR. 1L', 'MLEKO MOJA KRAVICA', null],
    ['JAJA 10KOM', 'JAJA SVEZA 10 KOM', null],
    ['JAJA 10KOM', 'JAJA 30KOM', 'size'],
    ['JAJA M KLASA 10KOM', 'JAJA SVEZA M 10/1', null],
    ['JAJA 10/1', 'JAJA 30/1', 'size'],
    ['PERFEX TOAL.PAPIR 3SL.10/1', 'TOAL.PAP.PERFEX 3SL 10/1', null],
    ['PELENE 10/1 1KG', 'PELENE 10KOM 1KG', null],
  ])('%s and %s joined: %s', (a, b, check) => {
    const pairOf = book([receipt(1, [[a, 10000]]), receipt(2, [[b, 11000]])]);
    const keys = pairOf.products.map((product) => product.key);
    const [name] = names(answer(['Ime', ...keys]), pairOf).names;
    expect(name?.keys).toHaveLength(2);
    expect(name?.check).toBe(check);
  });

  it('wants a look when one costs more than twice the other', () => {
    const cheap = (price: number) =>
      book([receipt(1, [['KAFA', 10000]]), receipt(2, [['KAFA C', price]])]);
    const check = (price: number) =>
      names(answer(['Kafa', 'KAFA', 'KAFA C']), cheap(price)).names[0]?.check;
    expect(check(20000)).toBeNull();
    expect(check(20100)).toBe('price');
  });

  it('says what is wrong when nothing can be used', () => {
    const message = (text: string) => {
      const read = readClearNames(text, book(yogurts));
      return read.ok ? null : read.message;
    };
    expect(message('Sure, I can help!')).toContain('no names in this answer');
    expect(message(answer([clear, SHORT]).slice(0, -5))).toContain('not whole');
    expect(message(answer(['Mleko', 'MLEKO']))).toContain('can’t use any name');
    expect(message('{"products": "none"}')).toContain('can’t use any name');
    expect(message('{"products": [{"name": 5, "from": [7, null]}]}')).toContain(
      'can’t use any name',
    );
  });
});
