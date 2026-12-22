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
});
