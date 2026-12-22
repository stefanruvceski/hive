import {
  debts,
  type GroupLedger,
  net,
  owedBetween,
  pairwise,
  simplify,
  transfersSaved,
  withMe,
} from './balances';
import type { ExpenseLike } from './splits';

const paid = (payer: string, amount: number, among: string[]): ExpenseLike => ({
  amount,
  rate: 1,
  method: 'equal',
  paidBy: { [payer]: amount },
  values: Object.fromEntries(among.map((id) => [id, 1])),
  items: [],
});

const ledger = (over: Partial<GroupLedger> = {}): GroupLedger => ({
  members: ['a', 'b', 'c'],
  simplify: true,
  expenses: [],
  payments: [],
  ...over,
});

describe('balances', () => {
  it("pair debts add up to each person's net balance, to the minor unit", () => {
    const g = ledger({
      members: ['a', 'b', 'c', 'd'],
      expenses: [
        {
          amount: 1000,
          rate: 1,
          method: 'equal',
          paidBy: { a: 333, b: 333, c: 334 },
          values: {},
          items: [],
        },
        { ...paid('d', 1001, ['a', 'b', 'c']), rate: 117.3 },
      ],
    });
    const fromDebts = new Map<string, number>();
    for (const d of pairwise(g)) {
      fromDebts.set(d.fromId, (fromDebts.get(d.fromId) ?? 0) - d.amount);
      fromDebts.set(d.toId, (fromDebts.get(d.toId) ?? 0) + d.amount);
    }
    for (const [id, v] of net(g)) expect(fromDebts.get(id) ?? 0).toBe(v);
  });

  it('nets to zero', () => {
    const g = ledger({ expenses: [paid('a', 9000, ['a', 'b', 'c'])] });
    expect(Object.fromEntries(net(g))).toEqual({ a: 6000, b: -3000, c: -3000 });
  });

  it('A owes B 20 and B owes C 20 → A pays C 20 when simplified', () => {
    // b paid 20 for a; c paid 20 for b.
    const g = ledger({
      expenses: [paid('b', 2000, ['a']), paid('c', 2000, ['b'])],
    });
    expect(pairwise(g)).toEqual([
      { fromId: 'a', toId: 'b', amount: 2000 },
      { fromId: 'b', toId: 'c', amount: 2000 },
    ]);
    expect(debts(g)).toEqual([{ fromId: 'a', toId: 'c', amount: 2000 }]);
    expect(transfersSaved(g)).toBe(1);
  });

  it('keeps the pairs when simplifying is off', () => {
    const g = ledger({
      simplify: false,
      expenses: [paid('b', 2000, ['a']), paid('c', 2000, ['b'])],
    });
    expect(debts(g)).toHaveLength(2);
  });

  it('nets a pair in both directions', () => {
    const g = ledger({
      members: ['a', 'b'],
      expenses: [paid('b', 3000, ['a']), paid('a', 1000, ['b'])],
    });
    expect(pairwise(g)).toEqual([{ fromId: 'a', toId: 'b', amount: 2000 }]);
  });

  it('a settle-up clears the debt', () => {
    const g = ledger({
      members: ['a', 'b'],
      expenses: [paid('b', 3000, ['a', 'b'])],
      payments: [{ fromId: 'a', toId: 'b', amount: 1500 }],
    });
    expect(debts(g)).toEqual([]);
    expect(debts({ ...g, simplify: false })).toEqual([]);
  });

  it('handles several payers on one expense', () => {
    const e: ExpenseLike = {
      amount: 9000,
      rate: 1,
      method: 'equal',
      paidBy: { a: 6000, b: 3000 },
      values: {},
      items: [],
    };
    const g = ledger({ expenses: [e] });
    expect(Object.fromEntries(net(g))).toEqual({ a: 3000, b: 0, c: -3000 });
    expect(debts(g)).toEqual([{ fromId: 'c', toId: 'a', amount: 3000 }]);
  });

  it('converts expenses in another currency', () => {
    const e: ExpenseLike = { ...paid('a', 1000, ['a', 'b']), rate: 117 };
    const g = ledger({ members: ['a', 'b'], expenses: [e] });
    expect(debts(g)).toEqual([{ fromId: 'b', toId: 'a', amount: 58_500 }]);
  });

  it('simplify never needs more than people − 1 transfers', () => {
    const balances = new Map([
      ['a', -500],
      ['b', -300],
      ['c', 200],
      ['d', 600],
    ]);
    const out = simplify(balances);
    expect(out.length).toBeLessThanOrEqual(3);
    expect(out.reduce((s, d) => s + d.amount, 0)).toBe(800);
  });

  it('shows my side of the debts', () => {
    const list = [
      { fromId: 'b', toId: 'me', amount: 500 },
      { fromId: 'me', toId: 'c', amount: 200 },
      { fromId: 'b', toId: 'c', amount: 100 },
    ];
    expect(Object.fromEntries(withMe(list, 'me'))).toEqual({ b: 500, c: -200 });
  });
});

describe('owedBetween', () => {
  it('reads one pair from the debts, and 0 for a pair that owes nothing', () => {
    const g = ledger({ expenses: [paid('a', 9000, ['a', 'b', 'c'])] });
    expect(owedBetween(g, 'b', 'a')).toBe(3000);
    expect(owedBetween(g, 'a', 'b')).toBe(0);
    expect(owedBetween(g, 'b', 'c')).toBe(0);
  });
});

describe('pairwise with a share below zero (saved by an older version)', () => {
  it('still adds up to everyone’s net balance', () => {
    // 100 paid by a; b's adjustment of −80 leaves b at −20, so a and c owe b as well.
    const e: ExpenseLike = {
      amount: 10_000,
      rate: 1,
      method: 'adjust',
      paidBy: { a: 10_000 },
      values: { a: 0, b: -8000, c: 0 },
      items: [],
    };
    const g = ledger({ expenses: [e], simplify: false });
    const fromDebts = new Map<string, number>();
    for (const d of debts(g)) {
      fromDebts.set(d.fromId, (fromDebts.get(d.fromId) ?? 0) - d.amount);
      fromDebts.set(d.toId, (fromDebts.get(d.toId) ?? 0) + d.amount);
    }
    expect(net(g).get('b')).toBe(2000);
    for (const [id, v] of net(g)) expect(fromDebts.get(id) ?? 0).toBe(v);
  });
});

describe('simplify, the fewest transfers', () => {
  it('finds pairs that cancel out where biggest-first would not', () => {
    // Biggest first pays a → x and needs 4 transfers; {a, y, z} and {b, x} need only 3.
    const balances = new Map([
      ['a', -900],
      ['b', -800],
      ['x', 800],
      ['y', 500],
      ['z', 400],
    ]);
    const out = simplify(balances);
    expect(out).toHaveLength(3);
    const left = new Map(balances);
    for (const d of out) {
      left.set(d.fromId, (left.get(d.fromId) ?? 0) + d.amount);
      left.set(d.toId, (left.get(d.toId) ?? 0) - d.amount);
    }
    expect([...left.values()]).toEqual([0, 0, 0, 0, 0]);
  });

  it('settles a crowd too big to check every way', () => {
    const crowd = new Map(
      Array.from({ length: 30 }, (_, i) => [`p${i}`, i % 2 ? 100 + i : -99 - i]),
    );
    const sum = [...crowd.values()].reduce((s, v) => s + v, 0);
    crowd.set('p0', (crowd.get('p0') ?? 0) - sum);
    expect(simplify(crowd).length).toBeLessThanOrEqual(29);
  });
});
