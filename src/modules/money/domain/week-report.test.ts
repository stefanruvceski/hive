import { moneyReport } from './week-report';

const entry = (day: number, amount: number, categoryId = 'food', more = {}) => ({
  id: `${day}-${amount}`,
  space: 'private' as const,
  businessId: null,
  kind: 'expense' as const,
  amountMinor: amount * 100,
  amountRsdMinor: amount * 100,
  currency: 'RSD',
  categoryId,
  date: `2026-12-${day}`,
  createdAt: '',
  note: '',
  recurringId: null,
  ...more,
});
const categories = [
  { id: 'food', name: 'Food', emoji: '🍔' },
  { id: 'fun', name: 'Fun', emoji: '🎉' },
];
const report = (entries: ReturnType<typeof entry>[]) =>
  moneyReport(entries, [], categories, '2026-12-21', '2026-12-23');

describe('moneyReport', () => {
  it('sums private spending, names the top category and shows the week before', () => {
    const { lines } = report([
      entry(21, 1000),
      entry(22, 3000, 'fun'),
      entry(16, 500),
      entry(22, 9000, 'food', { space: 'business' }),
      entry(22, 7000, 'food', { kind: 'income' }),
    ]);
    expect(lines).toEqual([
      { id: 'spent', label: 'Spent', value: '4.000 RSD', before: '500 RSD' },
      { id: 'top', label: 'Most on', value: '🎉 Fun, 3.000 RSD', before: '🍔 Food, 500 RSD' },
    ]);
  });

  it('counts a day without spending as zero, and leaves rent and today out', () => {
    const [spent] = report([
      entry(20, 100),
      entry(22, 300),
      entry(21, 40_000, 'food', { recurringId: 'rent' }),
      entry(23, 50),
    ]).measures;
    expect([...(spent?.values ?? [])]).toEqual([
      ['2026-12-20', 10_000],
      ['2026-12-21', 0],
      ['2026-12-22', 30_000],
    ]);
  });

  it('says nothing about an empty week', () => expect(report([]).lines).toEqual([]));
});
