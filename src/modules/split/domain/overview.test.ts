import { byMonth, categoryEmoji, ledgerOf, myBalance, myTotals, withPeople } from './overview';
import type { ExpenseLike } from './splits';

const expense = (
  groupId: string,
  payer: string,
  amount: number,
): ExpenseLike & { groupId: string } => ({
  groupId,
  amount,
  rate: 1,
  method: 'equal',
  paidBy: { [payer]: amount },
  values: {},
  items: [],
});

const couple = { id: 'g1', members: ['me', 'ana'], simplify: true, currency: 'RSD' };
const trip = { id: 'g2', members: ['me', 'ana', 'bo'], simplify: true, currency: 'EUR' };

describe('overview', () => {
  it('builds a group ledger from its own rows only', () => {
    const ledger = ledgerOf(
      couple,
      [expense('g1', 'me', 1000), expense('g2', 'me', 900)],
      [{ groupId: 'g1', fromId: 'ana', toId: 'me', amountMinor: 200 }],
    );
    expect(ledger.expenses).toHaveLength(1);
    expect(ledger.payments).toEqual([{ fromId: 'ana', toId: 'me', amount: 200 }]);
    expect(myBalance(ledger, 'me')).toBe(300);
  });

  it('totals what I am owed and owe by currency', () => {
    const totals = myTotals(
      [couple, trip],
      [expense('g1', 'me', 1000), expense('g2', 'bo', 900)],
      [],
      'me',
    );
    expect(Object.fromEntries(totals.owed)).toEqual({ RSD: 500 });
    expect(Object.fromEntries(totals.owe)).toEqual({ EUR: 300 });
  });

  it('balances with each person across groups', () => {
    const map = withPeople(
      [couple, trip],
      [expense('g1', 'me', 1000), expense('g2', 'me', 900)],
      [],
      'me',
    );
    expect(Object.fromEntries(map.get('ana') ?? [])).toEqual({ RSD: 500, EUR: 300 });
  });

  it('groups by month, newest first', () => {
    const sections = byMonth([
      { date: '2026-11-03' },
      { date: '2026-12-01' },
      { date: '2026-11-20' },
    ]);
    expect(sections.map(([m, list]) => [m, list.length])).toEqual([
      ['2026-12', 1],
      ['2026-11', 2],
    ]);
  });

  it('knows category emoji', () => {
    expect(categoryEmoji('Food')).toBe('🍽️');
    expect(categoryEmoji('Unknown')).toBe('🧾');
  });
});
