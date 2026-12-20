import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import {
  type ExpenseDraft,
  type GroupDraft,
  useAddPartner,
  useArchiveGroup,
  useDeleteExpense,
  useDeleteGroup,
  useDeletePayment,
  useRenamePerson,
  useSaveExpense,
  useSaveGroup,
  useSavePayment,
  useSetSimplify,
  useSplitState,
} from './queries';
import { splitExpenses, splitItemPeople, splitItems } from './schema';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

beforeEach(() => openTestDatabase());

const state = () => readQuery(useSplitState);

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
  title: ' Dinner ',
  amount: 3000,
  currency: 'EUR',
  rate: 1,
  date: '2026-12-01',
  category: 'food',
  method: 'equal',
  paidBy: {},
  values: {},
  items: [],
  note: '',
  ...over,
});

describe('Split data in SQLite', () => {
  it('adds a partner as a two-person group with "You", created once', async () => {
    const first = await runMutation(useAddPartner, { name: ' Ana ', currency: 'RSD' });
    await runMutation(useAddPartner, { name: 'Bo', currency: 'RSD' });

    const s = await state();
    expect(s.me?.name).toBe('You');
    expect(s.people.map((p) => p.name)).toEqual(['You', 'Ana', 'Bo']);
    const couple = s.groups.find((g) => g.id === first);
    expect(couple).toMatchObject({ name: 'You & Ana', kind: 'couple', simplify: true });
    expect(couple?.members).toEqual([s.me?.id, s.people[1]?.id]);
    await expect(runMutation(useAddPartner, { name: ' ', currency: 'RSD' })).rejects.toThrow(
      'Enter a name.',
    );
  });

  it('saves an expense with its payers and shares, and replaces them on edit', async () => {
    const groupId = await runMutation(useSaveGroup, group());
    const { me, people } = await state();
    const ana = people.find((p) => p.name === 'Ana')!.id;
    const id = await runMutation(
      useSaveExpense,
      expense(groupId, {
        paidBy: { [me!.id]: 3000, [ana]: 0 },
        method: 'exact',
        values: { [ana]: 3000 },
      }),
    );

    let saved = (await state()).expenses[0];
    expect(saved).toMatchObject({ id, title: 'Dinner', amount: 3000, paidBy: { [me!.id]: 3000 } });
    expect(saved?.values).toEqual({ [ana]: 3000 });

    await runMutation(
      useSaveExpense,
      expense(groupId, {
        id,
        method: 'items',
        paidBy: { [ana]: 3000 },
        items: [{ name: 'Pizza', amount: 3000, people: [me!.id] }],
      }),
    );
    saved = (await state()).expenses[0];
    expect(saved).toMatchObject({ method: 'items', paidBy: { [ana]: 3000 }, values: {} });
    expect(saved?.items).toEqual([{ name: 'Pizza', amount: 3000, people: [me!.id] }]);
  });

  it('keeps people who have expenses in the group when an edit drops them', async () => {
    const groupId = await runMutation(useSaveGroup, group());
    const { me, people } = await state();
    const ana = people.find((p) => p.name === 'Ana')!.id;
    const bo = people.find((p) => p.name === 'Bo')!.id;
    await runMutation(useSaveExpense, expense(groupId, { paidBy: { [ana]: 3000 } }));

    await runMutation(
      useSaveGroup,
      group({ id: groupId, name: 'Trip 2', newNames: [], memberIds: [bo] }),
    );

    const saved = (await state()).groups[0];
    expect(saved?.name).toBe('Trip 2');
    // Ana paid, so she stays although the edit left her out.
    expect(saved?.members).toEqual([me!.id, bo, ana]);
    await expect(runMutation(useSaveGroup, group({ newNames: [], memberIds: [] }))).rejects.toThrow(
      'A group needs at least two people.',
    );
  });

  it('refuses an expense that does not add up', async () => {
    const groupId = await runMutation(useSaveGroup, group());
    const ana = (await state()).people.find((p) => p.name === 'Ana')!.id;

    await expect(runMutation(useSaveExpense, expense(groupId))).rejects.toThrow('Pick who paid.');
    await expect(
      runMutation(useSaveExpense, expense(groupId, { paidBy: { [ana]: 2000 } })),
    ).rejects.toThrow('Who paid adds up to 20, not 30.');
    expect((await state()).expenses).toEqual([]);
  });

  it('keeps someone who only had an item in a group when an edit drops them', async () => {
    const groupId = await runMutation(useSaveGroup, group());
    const { me, people } = await state();
    const ana = people.find((p) => p.name === 'Ana')!.id;
    const bo = people.find((p) => p.name === 'Bo')!.id;
    await runMutation(
      useSaveExpense,
      expense(groupId, {
        method: 'items',
        paidBy: { [me!.id]: 3000 },
        items: [{ name: 'Wine', amount: 3000, people: [bo] }],
      }),
    );

    await runMutation(useSaveGroup, group({ id: groupId, newNames: [], memberIds: [ana] }));

    expect((await state()).groups[0]?.members).toEqual([me!.id, ana, bo]);
  });

  it('deleting a group deletes its members, expenses, payers, shares and settle-ups', async () => {
    const groupId = await runMutation(useSaveGroup, group());
    const { me, people } = await state();
    const ana = people.find((p) => p.name === 'Ana')!.id;
    await runMutation(
      useSaveExpense,
      expense(groupId, { paidBy: { [ana]: 3000 }, values: { [me!.id]: 1 } }),
    );
    await runMutation(useSavePayment, {
      id: null,
      groupId,
      fromId: me!.id,
      toId: ana,
      amount: 500,
      date: '2026-12-02',
      note: '',
    });

    await runMutation(useDeleteGroup, groupId);

    const s = await state();
    expect(s.groups).toEqual([]);
    expect(s.expenses).toEqual([]);
    expect(s.payments).toEqual([]);
    expect(s.people).toHaveLength(3);
  });

  it('records, edits and deletes a settle-up, refusing a payment to oneself', async () => {
    const groupId = await runMutation(useSaveGroup, group());
    const { me, people } = await state();
    const ana = people.find((p) => p.name === 'Ana')!.id;
    const draft = {
      id: null,
      groupId,
      fromId: me!.id,
      toId: ana,
      amount: 500,
      date: '2026-12-02',
      note: ' x ',
    };
    const id = await runMutation(useSavePayment, draft);
    await runMutation(useSavePayment, { ...draft, id, amount: 700 });

    expect((await state()).payments).toEqual([
      expect.objectContaining({ id, amountMinor: 700, note: 'x' }),
    ]);
    await expect(runMutation(useSavePayment, { ...draft, toId: me!.id })).rejects.toThrow(
      'Pick two different people.',
    );
    await expect(runMutation(useSavePayment, { ...draft, amount: 0 })).rejects.toThrow(
      'Enter an amount.',
    );

    await runMutation(useDeletePayment, id);
    expect((await state()).payments).toEqual([]);
  });

  it('archives, renames, toggles simplify and deletes an expense', async () => {
    const groupId = await runMutation(useSaveGroup, group());
    const ana = (await state()).people.find((p) => p.name === 'Ana')!.id;
    const expenseId = await runMutation(
      useSaveExpense,
      expense(groupId, { paidBy: { [ana]: 3000 } }),
    );

    await runMutation(useArchiveGroup, { id: groupId, archived: true });
    await runMutation(useSetSimplify, { groupId, simplify: false });
    await runMutation(useRenamePerson, { id: ana, name: 'Anna' });
    await runMutation(useDeleteExpense, expenseId);

    const s = await state();
    expect(s.groups[0]?.archivedAt).not.toBeNull();
    expect(s.groups[0]?.simplify).toBe(false);
    expect(s.people.find((p) => p.id === ana)?.name).toBe('Anna');
    expect(s.expenses).toEqual([]);
    await runMutation(useArchiveGroup, { id: groupId, archived: false });
    expect((await state()).groups[0]?.archivedAt).toBeNull();
  });
});

describe('Split data at scale', () => {
  it('keeps an item-only person in a group with more expenses than SQLite takes variables', async () => {
    const groupId = await runMutation(useSaveGroup, group({ newNames: ['Ana', 'Bo', 'Cy'] }));
    const { me, people } = await state();
    const bo = people.find((p) => p.name === 'Bo')!.id;
    const cy = people.find((p) => p.name === 'Cy')!.id;
    const db = getDb();
    const createdAt = '2026-12-01T10:00:00.000Z';
    const rows = Array.from({ length: 33000 }, (_, i) => ({
      id: `bulk-${i}`,
      groupId,
      title: `Coffee ${i}`,
      amountMinor: 100,
      currency: 'EUR',
      rate: 1,
      date: '2026-12-01',
      category: 'food',
      method: 'items' as const,
      note: '',
      createdAt,
    }));
    for (let at = 0; at < rows.length; at += 500)
      db.insert(splitExpenses)
        .values(rows.slice(at, at + 500))
        .run();
    const last = rows[rows.length - 1]!.id;
    db.insert(splitItems)
      .values({ id: 'it-1', expenseId: last, name: 'Cake', amountMinor: 100, position: 0 })
      .run();
    db.insert(splitItemPeople).values({ itemId: 'it-1', personId: cy }).run();

    await runMutation(useSaveGroup, group({ id: groupId, newNames: [], memberIds: [bo] }));

    // Cy only shares an item on the last of 33,000 expenses (more than the 32,766 variables SQLite
    // takes in one statement), and still stays a member.
    expect((await state()).groups[0]?.members).toEqual([me!.id, bo, cy]);
  });
});
