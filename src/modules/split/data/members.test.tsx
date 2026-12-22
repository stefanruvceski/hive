// Who is in a group and who an expense names: joining, leaving, merging, deleting.
import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import {
  type ExpenseDraft,
  type GroupDraft,
  useAddPartner,
  useDeletePerson,
  useMergePeople,
  useRenamePerson,
  useSaveExpense,
  useSaveGroup,
  useSavePayment,
  useSplitState,
} from './queries';
import { splitShares } from './schema';
import { debts, net } from '../domain/balances';
import { ledgerOf } from '../domain/overview';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

beforeEach(() => openTestDatabase());

const state = () => readQuery(useSplitState);
const idOf = async (name: string) => (await state()).people.find((p) => p.name === name)!.id;
const myId = async () => (await state()).me!.id;

const group = (over: Partial<GroupDraft> = {}): GroupDraft => ({
  id: null,
  name: 'Trip',
  kind: 'trip',
  currency: 'EUR',
  simplify: true,
  memberIds: [],
  newNames: ['Ana', 'Bo'],
  defaultMethod: null,
  defaultValues: null,
  ...over,
});

const expense = (groupId: string, over: Partial<ExpenseDraft> = {}): ExpenseDraft => ({
  id: null,
  groupId,
  title: 'Dinner',
  amount: 3000,
  currency: 'EUR',
  rate: 1,
  date: '2026-12-01',
  category: 'Food',
  method: 'equal',
  paidBy: {},
  values: {},
  items: [],
  note: '',
  ...over,
});

const balances = async (groupId: string) => {
  const s = await state();
  const g = s.groups.find((x) => x.id === groupId)!;
  const names = new Map(s.people.map((p) => [p.id, p.name]));
  const all = net(ledgerOf(g, s.expenses, s.payments));
  return Object.fromEntries([...all].map(([id, v]) => [names.get(id), v]));
};

describe('people outside the group', () => {
  it('refuses an expense or a payment that names one', async () => {
    const trip = await runMutation(useSaveGroup, group());
    await runMutation(useAddPartner, { name: 'Zed', currency: 'EUR' });
    const [me, ana, zed] = [await myId(), await idOf('Ana'), await idOf('Zed')];

    await expect(
      runMutation(
        useSaveExpense,
        expense(trip, {
          method: 'items',
          paidBy: { [me]: 3000 },
          items: [{ name: 'Wine', amount: 3000, people: [ana, zed] }],
        }),
      ),
    ).rejects.toThrow('Someone on this expense is not in the group.');
    await expect(
      runMutation(useSavePayment, {
        id: null,
        groupId: trip,
        fromId: zed,
        toId: me,
        amount: 100,
        date: '2026-12-01',
        note: '',
      }),
    ).rejects.toThrow('Pick people who are in this group.');
    expect((await state()).expenses).toEqual([]);
  });
});

describe('a new member', () => {
  it('gets no part of an expense split before they joined', async () => {
    const trip = await runMutation(useSaveGroup, group());
    const [me, ana, bo] = [await myId(), await idOf('Ana'), await idOf('Bo')];
    await runMutation(useSaveExpense, expense(trip, { paidBy: { [me]: 3000 } }));
    // As older versions saved it: nobody ticked, read as "everyone".
    getDb().delete(splitShares).run();
    const before = await balances(trip);
    expect(before).toEqual({ You: 2000, Ana: -1000, Bo: -1000 });

    await runMutation(useSaveGroup, group({ id: trip, memberIds: [ana, bo], newNames: ['Cleo'] }));

    expect(await balances(trip)).toEqual({ ...before, Cleo: 0 });
  });

  it('takes the part typed for them in the default split', async () => {
    const trip = await runMutation(useSaveGroup, group());
    const [me, ana, bo] = [await myId(), await idOf('Ana'), await idOf('Bo')];
    await runMutation(
      useSaveGroup,
      group({
        id: trip,
        memberIds: [ana, bo],
        newNames: ['Cleo'],
        defaultMethod: 'percent',
        defaultValues: { [me]: 40, [ana]: 30, [bo]: 20 },
        newDefaults: [10],
      }),
    );
    const cleo = await idOf('Cleo');
    expect(JSON.parse((await state()).groups[0]!.defaultValues!)).toEqual({
      [me]: 40,
      [ana]: 30,
      [bo]: 20,
      [cleo]: 10,
    });
  });
});

describe('the group’s currency', () => {
  it('stays once there is an expense or only a payment', async () => {
    const trip = await runMutation(useSaveGroup, group());
    const [me, ana, bo] = [await myId(), await idOf('Ana'), await idOf('Bo')];
    const edit = group({ id: trip, memberIds: [ana, bo], newNames: [], currency: 'RSD' });
    await runMutation(useSavePayment, {
      id: null,
      groupId: trip,
      fromId: ana,
      toId: me,
      amount: 100,
      date: '2026-12-01',
      note: '',
    });
    await expect(runMutation(useSaveGroup, edit)).rejects.toThrow('The currency is fixed');
    await runMutation(useSaveGroup, { ...edit, currency: 'EUR', name: 'Greece' });
    expect((await state()).groups[0]).toMatchObject({ name: 'Greece', currency: 'EUR' });
  });
});

describe('the same person', () => {
  it('is reused when their name is typed again', async () => {
    await runMutation(useAddPartner, { name: 'Ana', currency: 'RSD' });
    await runMutation(useSaveGroup, group({ newNames: [' ana ', 'Bo'] }));
    await runMutation(useAddPartner, { name: 'ANA', currency: 'EUR' });

    const s = await state();
    expect(s.people.map((p) => p.name)).toEqual(['You', 'Ana', 'Bo']);
    expect(s.groups).toHaveLength(3);
  });

  it('cannot get a name someone else has', async () => {
    await runMutation(useSaveGroup, group());
    const bo = await idOf('Bo');
    await expect(runMutation(useRenamePerson, { id: bo, name: 'ana' })).rejects.toThrow(
      'You already have someone called Ana.',
    );
    await runMutation(useRenamePerson, { id: bo, name: 'BO' });
    expect((await state()).people.map((p) => p.name)).toEqual(['You', 'Ana', 'BO']);
  });

  it('is merged with every balance unchanged, only when they share no group', async () => {
    const pair = await runMutation(useAddPartner, { name: 'Ana', currency: 'EUR' });
    const trip = await runMutation(useSaveGroup, group({ newNames: ['Ana M.', 'Bo'] }));
    const [me, ana, twin, bo] = [
      await myId(),
      await idOf('Ana'),
      await idOf('Ana M.'),
      await idOf('Bo'),
    ];
    await runMutation(
      useSaveGroup,
      group({
        id: trip,
        memberIds: [twin, bo],
        newNames: [],
        defaultMethod: 'shares',
        defaultValues: { [me]: 1, [twin]: 2, [bo]: 1 },
      }),
    );
    await runMutation(
      useSaveExpense,
      expense(trip, { method: 'shares', paidBy: { [twin]: 3000 }, values: { [me]: 1, [twin]: 2 } }),
    );
    await runMutation(
      useSaveExpense,
      expense(trip, {
        method: 'items',
        paidBy: { [me]: 3000 },
        items: [{ name: 'Wine', amount: 3000, people: [twin, bo] }],
      }),
    );
    await runMutation(useSaveExpense, expense(pair, { paidBy: { [me]: 3000 } }));
    await runMutation(useSavePayment, {
      id: null,
      groupId: trip,
      fromId: twin,
      toId: me,
      amount: 100,
      date: '2026-12-02',
      note: '',
    });
    const before = await balances(trip);
    const pairBefore = await balances(pair);

    await expect(runMutation(useMergePeople, { fromId: twin, intoId: bo })).rejects.toThrow(
      'They share a group',
    );
    await runMutation(useMergePeople, { fromId: twin, intoId: ana });

    const { 'Ana M.': twinBalance, ...rest } = before;
    expect(await balances(trip)).toEqual({ ...rest, Ana: twinBalance });
    expect(await balances(pair)).toEqual(pairBefore);
    const s = await state();
    expect(s.people.map((p) => p.name)).toEqual(['You', 'Ana', 'Bo']);
    const merged = s.groups.find((g) => g.id === trip)!;
    expect(JSON.parse(merged.defaultValues!)).toEqual({ [me]: 1, [ana]: 2, [bo]: 1 });
    expect(debts(ledgerOf(merged, s.expenses, s.payments)).length).toBeGreaterThan(0);
  });

  it('can be deleted only when they are in no group', async () => {
    const trip = await runMutation(useSaveGroup, group());
    const [me, ana, bo] = [await myId(), await idOf('Ana'), await idOf('Bo')];
    await expect(runMutation(useDeletePerson, bo)).rejects.toThrow('They are in a group');
    await expect(runMutation(useDeletePerson, me)).rejects.toThrow('They are in a group');
    await runMutation(useSaveGroup, group({ id: trip, memberIds: [ana], newNames: [] }));
    await runMutation(useDeletePerson, bo);
    expect((await state()).people.map((p) => p.name)).toEqual(['You', 'Ana']);
  });
});
