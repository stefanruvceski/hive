import { type PriceReceipt, pricePoints, products } from './price-book';
import { byShop, listText, runningLow } from './running-low';

const receipt = (date: string, shop: string, name: string, unitPrice = 10_000): PriceReceipt => ({
  id: `${date}-${shop}-${name}`,
  status: 'ok',
  addedAt: 0,
  time: `${date}T10:00:00`,
  company: shop,
  shop,
  tin: null,
  refund: false,
  items: [{ name, quantity: 1, unitPrice, unit: 'KOM' }],
});
const day = (of: number) => `2026-12-${String(of).padStart(2, '0')}`;
const bought = (name: string, days: number[], shop = 'Alfa', price?: number) =>
  days.map((date) => receipt(day(date), shop, name, price));
const low = (receipts: PriceReceipt[], today: string) =>
  runningLow(products(pricePoints(receipts), []), today);
const names = (receipts: PriceReceipt[], today: string) =>
  low(receipts, today).map(({ product }) => product.name);

describe('runningLow', () => {
  const milk = bought('MLEKO 1L', [1, 6, 11, 16]);

  it('shows what is bought every few days once it is due again', () => {
    expect(low(milk, day(21))).toMatchObject([{ every: 5, since: 5, shop: 'Alfa', price: 10_000 }]);
    expect(names(milk, day(20))).toEqual(['MLEKO 1L']);
    expect(names(milk, day(18))).toEqual([]);
  });

  it('forgets what the user stopped buying', () => {
    expect(names(milk, day(31))).toEqual(['MLEKO 1L']);
    expect(names(milk, '2027-01-01')).toEqual([]);
  });

  it('needs a habit: enough purchases, at regular times, on different days', () => {
    expect(names(bought('HLEB', [1, 6, 11]), day(16))).toEqual([]);
    expect(names(bought('SIR', [1, 2, 3, 24]), day(26))).toEqual([]);
    expect(names([...bought('ULJE', [1, 1, 6]), receipt(day(6), 'Beta', 'ULJE')], day(11))).toEqual([]); // prettier-ignore
  });

  it('leaves bags out', () => {
    expect(names(bought('KESA TREGERICA', [1, 6, 11, 16]), day(21))).toEqual([]);
  });

  it('puts the most overdue first and sends each to its cheapest shop', () => {
    const receipts = [
      ...milk,
      receipt(day(11), 'Beta', 'MLEKO 1L', 9_000),
      ...bought('KAFA 200G', [2, 6, 10, 14], 'Alfa'),
      ...bought('JAJA 10', [1, 6, 11, 16], 'Alfa'),
    ];
    const found = low(receipts, day(22));
    expect(found[0]?.product.name).toBe('KAFA 200G');
    const lists = byShop(found);
    expect(lists.map(({ shop, items }) => [shop, items.length])).toEqual([['Alfa', 2], ['Beta', 1]]); // prettier-ignore
    expect(listText(lists)).toBe('Alfa\n- KAFA 200G\n- JAJA 10\n\nBeta\n- MLEKO 1L');
  });
});
