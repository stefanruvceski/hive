import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import {
  useAddPartner,
  useArchiveGroup,
  useSaveExpense,
  useSaveGroup,
  useSavePayment,
  useSplitState,
  useSplitTotals,
} from './queries';
import { splitGroups, splitMembers, splitPeople } from './schema';
import { myTotals } from '../domain/overview';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

beforeEach(() => openTestDatabase());

const totals = async () => {
  const { totals: t, groups } = await readQuery(useSplitTotals);
  return { groups, owed: t && Object.fromEntries(t.owed), owe: t && Object.fromEntries(t.owe) };
};

const expense = {
  id: null,
  title: 'Dinner',
  currency: 'EUR',
  rate: 1,
  date: '2026-12-01',
  category: 'Food',
  values: {},
  items: [],
  note: '',
};

describe('useSplitTotals', () => {
  it('has nothing to say before the first group', async () => {
    expect(await totals()).toEqual({ groups: 0, owed: null, owe: null });
  });

  it('gives the same totals as the whole state, leaving archived groups out', async () => {
    const pair = await runMutation(useAddPartner, { name: 'Ana', currency: 'EUR' });
    const { me, people } = await readQuery(useSplitState);
    const ana = people.find((p) => p.name === 'Ana')!.id;
    const flat = await runMutation(useSaveGroup, {
      id: null,
      name: 'Flat',
      kind: 'home',
      currency: 'RSD',
      simplify: false,
      memberIds: [ana],
      newNames: ['Bo'],
      defaultMethod: null,
      defaultValues: null,
    });
    const old = await runMutation(useAddPartner, { name: 'Cy', currency: 'CHF' });
    const paidBy = (id: string, amount: number) => ({ paidBy: { [id]: amount }, amount });
    await runMutation(useSaveExpense, {
      ...expense,
      groupId: pair,
      method: 'items',
      ...paidBy(me!.id, 3000),
      items: [{ name: 'Wine', amount: 2000, people: [ana] }],
    });
    // Abroad: 10.00 EUR at 117.2 in a dinar group.
    await runMutation(useSaveExpense, {
      ...expense,
      groupId: flat,
      method: 'percent',
      rate: 117.2,
      ...paidBy(ana, 1000),
      values: { [me!.id]: 25, [ana]: 75 },
    });
    await runMutation(useSavePayment, {
      id: null,
      groupId: pair,
      fromId: ana,
      toId: me!.id,
      amount: 500,
      date: '2026-12-02',
      note: '',
    });
    await runMutation(useSaveExpense, {
      ...expense,
      groupId: old,
      currency: 'CHF',
      method: 'equal',
      ...paidBy(me!.id, 700),
    });
    await runMutation(useArchiveGroup, { id: old, archived: true });

    expect(await totals()).toEqual({ groups: 2, owed: { EUR: 2500 }, owe: { RSD: 29_300 } });

    const s = await readQuery(useSplitState);
    const live = s.groups.filter((g) => !g.archivedAt);
    const whole = myTotals(live, s.expenses, s.payments, me!.id);
    expect(Object.fromEntries(whole.owed)).toEqual({ EUR: 2500 });
    expect(Object.fromEntries(whole.owe)).toEqual({ RSD: 29_300 });
  });

  it('gives the cent that cannot be divided to the same person as Split', async () => {
    const db = await openTestDatabase();
    const createdAt = '2026-12-01T10:00:00.000Z';
    // My id sorts last, while I come first on the expense.
    db.insert(splitPeople)
      .values([
        { id: 'z-me', name: 'You', isMe: true, createdAt },
        { id: 'a-ana', name: 'Ana', createdAt },
      ])
      .run();
    db.insert(splitGroups)
      .values({ id: 'g', name: 'Trip', kind: 'trip', currency: 'EUR', createdAt })
      .run();
    db.insert(splitMembers)
      .values([
        { groupId: 'g', personId: 'z-me', position: 0 },
        { groupId: 'g', personId: 'a-ana', position: 1 },
      ])
      .run();
    await runMutation(useSaveExpense, {
      ...expense,
      groupId: 'g',
      method: 'percent',
      amount: 101,
      paidBy: { 'a-ana': 101 },
      values: { 'z-me': 50, 'a-ana': 50 },
    });

    const s = await readQuery(useSplitState);
    const whole = myTotals(s.groups, s.expenses, s.payments, 'z-me');
    expect(Object.fromEntries(whole.owe)).toEqual({ EUR: 51 });
    expect(await totals()).toEqual({ groups: 1, owed: {}, owe: { EUR: 51 } });
  });
});
