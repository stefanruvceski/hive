import {
  activityOf,
  balanceIn,
  balanceText,
  byMonth,
  categoryEmoji,
  ledgerOf,
  matches,
  myBalance,
  myDebts,
  myPart,
  myTotals,
  peopleOf,
  spent,
  totalsOf,
  withPeople,
} from './overview';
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

describe('one group’s history', () => {
  const day = (date: string, at: string) => ({ date, createdAt: `2026-12-20T${at}:00.000Z` });

  it('mixes expenses and settle-ups by day, then by when they were added', () => {
    const list = activityOf(
      [
        { ...day('2026-12-05', '09:00'), id: 'e1' },
        { ...day('2026-12-01', '08:00'), id: 'e2' },
      ],
      [
        { ...day('2026-12-05', '10:00'), id: 'p1' },
        { ...day('2026-12-03', '07:00'), id: 'p2' },
      ],
    );
    expect(list.map((a) => a.row.id)).toEqual(['p1', 'e1', 'p2', 'e2']);
  });

  it('says what an expense means for me', () => {
    const paidForMe = { ...expense('g1', 'me', 1000), values: { me: 1 } };
    expect(myPart(paidForMe, couple.members, 'me')).toEqual({ kind: 'even', amount: 1000 });
    expect(myPart(expense('g1', 'me', 1000), couple.members, 'me')).toEqual({
      kind: 'lent',
      amount: 500,
    });
    expect(myPart(expense('g1', 'ana', 1000), couple.members, 'me')).toEqual({
      kind: 'borrowed',
      amount: 500,
    });
    const theirs = { ...expense('g1', 'ana', 1000), values: { ana: 1 } };
    expect(myPart(theirs, couple.members, 'me')).toEqual({ kind: 'none', amount: 1000 });
  });

  it('adds up what the group spent and my share, in its currency', () => {
    const abroad = { ...expense('g1', 'ana', 1000), rate: 117.2 };
    expect(spent([expense('g1', 'me', 1000), abroad], couple.members, 'me')).toEqual({
      total: 118_200,
      mine: 59_100,
    });
  });

  it('writes the balance as text to send', () => {
    const name = (id: string) => (id === 'me' ? 'Stef' : 'Ana');
    const format = (v: number) => `${v} RSD`;
    expect(balanceText('Flat', [], name, format)).toBe('Flat: all settled up.');
    expect(balanceText('Flat', [{ fromId: 'ana', toId: 'me', amount: 5 }], name, format)).toBe(
      'Flat, who owes whom:\nAna → Stef: 5 RSD',
    );
  });

  it('searches in either script', () => {
    expect(matches('ćevapi', ['Ћевапи za sve'])).toBe(true);
    expect(matches('', ['x'])).toBe(true);
    expect(matches('taxi', ['Dinner', 'Food'])).toBe(false);
  });
});

describe('my debts, once per group', () => {
  const mine = myDebts(
    [couple, trip],
    [expense('g1', 'me', 1000), expense('g2', 'bo', 900)],
    [],
    'me',
  );

  it('gives each group’s balance', () => {
    expect(balanceIn(mine, 'g1')).toBe(500);
    expect(balanceIn(mine, 'g2')).toBe(-300);
    expect(balanceIn(mine, 'gone')).toBe(0);
  });

  it('counts only the groups asked for', () => {
    expect(Object.fromEntries(totalsOf([couple], mine).owe)).toEqual({});
    expect([...peopleOf([trip], mine).keys()]).toEqual(['bo']);
  });
});
