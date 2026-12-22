import { budgetsInUse } from './budgets';
import { moneyHomeSummary } from './home-summary';
import { changePercent, monthOutlook, monthSummary } from './overview';

type Extra = {
  kind?: 'expense' | 'income' | 'payout';
  space?: 'private' | 'business';
  businessId?: string | null;
  categoryId?: string | null;
  date?: string;
};
let next = 0;
const entry = (amountRsdMinor: number, extra: Extra = {}) => ({
  id: `e${(next += 1)}`,
  kind: 'expense' as const,
  space: 'private' as const,
  businessId: null,
  categoryId: 'food' as string | null,
  date: '2026-11-02',
  createdAt: '',
  amountRsdMinor,
  ...extra,
});
const category = (id: string, extra: object = {}) => ({
  id,
  space: 'private' as 'private' | 'business',
  kind: 'expense',
  archivedAt: null as string | null,
  ...extra,
});
const budget = (categoryId: string, limitMinor: number) => ({
  categoryId,
  fromMonth: '2026-01',
  limitMinor,
});

describe('budgetsInUse', () => {
  it('measures a business budget over all businesses, whichever is open (F17)', () => {
    const fuel = [
      entry(4000, { space: 'business', businessId: 'b1', categoryId: 'fuel' }),
      entry(5000, { space: 'business', businessId: 'b2', categoryId: 'fuel' }),
    ];
    const used = budgetsInUse(
      fuel,
      [],
      [category('fuel', { space: 'business' })],
      [budget('fuel', 10000)],
      'b1',
      '2026-11',
    );
    expect(used).toMatchObject([{ spent: 9000, limit: 10000, state: 'warn' }]);
  });

  it('skips archived categories and puts the fullest first (F13)', () => {
    const used = budgetsInUse(
      [entry(1000), entry(9000, { categoryId: 'fun' })],
      [],
      [category('food'), category('fun'), category('old', { archivedAt: '2026-10-01' })],
      [budget('food', 10000), budget('fun', 9000), budget('old', 1)],
      'private',
      '2026-11',
    );
    expect(used.map((use) => [use.category.id, use.state])).toEqual([
      ['fun', 'over'],
      ['food', 'ok'],
    ]);
  });
});

it('rings spending over a payout too, so it is not "1000% of income" (F13)', () => {
  const summary = moneyHomeSummary(
    [
      entry(1000, { kind: 'income' }),
      entry(9000, { kind: 'payout', categoryId: null }),
      entry(5000),
    ],
    [],
    [],
    [],
    [],
    'private',
    '2026-11-02',
  );
  expect(summary).toMatchObject({ ring: { share: 0.5, text: '50%' } });
});

it('keeps the shares of categories within 100% when one was refunded (F15)', () => {
  const summary = monthSummary([entry(10000), entry(-5000, { categoryId: 'fun' })], []);
  expect(summary.byCategory).toMatchObject([
    { categoryId: 'food', share: 1 },
    { categoryId: 'fun', share: 0 },
  ]);
  expect(summary.biggest).toHaveLength(1);
});

describe('monthOutlook (F21)', () => {
  const history = [
    entry(30000, { date: '2026-10-01' }),
    entry(10000, { date: '2026-10-20' }),
    entry(30000, { date: '2026-09-01' }),
    entry(20000, { date: '2026-09-25' }),
    entry(30000, { date: '2026-11-01' }),
  ];

  it('compares a running month with the same days and adds what usually still comes', () => {
    expect(monthOutlook(history, '2026-11', '2026-11-02')).toEqual({
      previous: 30000,
      average: 45000,
      estimate: 45000,
    });
  });

  it('compares a finished month as a whole and estimates nothing', () => {
    expect(monthOutlook(history, '2026-10', '2026-11-02')).toEqual({
      previous: 50000,
      average: 50000,
      estimate: null,
    });
  });

  it('has nothing to compare a first month with', () => {
    expect(monthOutlook([entry(1)], '2026-11', '2026-11-02')).toEqual({
      previous: 0,
      average: null,
      estimate: null,
    });
    expect(changePercent(100, 0)).toBeNull();
    expect(changePercent(150, 100)).toBe(50);
  });
});
