// Repeating expenses, and undoing a delete.
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import {
  type ExpenseDraft,
  useAddPartner,
  useAddRepeats,
  useArchiveGroup,
  useDeleteExpense,
  useDeletePayment,
  useRestoreExpense,
  useRestorePayment,
  useSaveExpense,
  useSavePayment,
  useSplitState,
} from './queries';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

const on = (day: string) => jest.setSystemTime(new Date(`${day}T10:00:00`));

beforeEach(async () => {
  // Only the clock: promises and React keep their real timers.
  jest.useFakeTimers({ now: new Date('2026-12-05T10:00:00'), advanceTimers: true });
  await openTestDatabase();
});
afterEach(() => jest.useRealTimers());

const state = () => readQuery(useSplitState);

async function pair() {
  const groupId = await runMutation(useAddPartner, { name: 'Ana', currency: 'RSD' });
  const s = await state();
  return { groupId, me: s.me!.id, ana: s.people[1]!.id };
}

const rent = (groupId: string, payer: string, over: Partial<ExpenseDraft> = {}): ExpenseDraft => ({
  id: null,
  groupId,
  title: 'Rent',
  amount: 50_000,
  currency: 'RSD',
  rate: 1,
  date: '2026-12-01',
  category: 'Rent',
  method: 'equal',
  paidBy: { [payer]: 50_000 },
  values: {},
  items: [],
  note: '',
  repeat: 'monthly',
  ...over,
});

const days = async () => (await state()).expenses.map((e) => e.date);

describe('repeating expenses', () => {
  it('adds a copy for each day due, once, with the same payers and shares', async () => {
    const { groupId, me, ana } = await pair();
    const id = await runMutation(
      useSaveExpense,
      rent(groupId, me, { method: 'percent', values: { [me]: 60, [ana]: 40 } }),
    );

    expect(await runMutation(useAddRepeats, '2026-12-31')).toBe(0);
    expect(await runMutation(useAddRepeats, '2027-02-10')).toBe(2);
    expect(await runMutation(useAddRepeats, '2027-02-10')).toBe(0);

    expect(await days()).toEqual(['2027-02-01', '2027-01-01', '2026-12-01']);
    const copy = (await state()).expenses[0];
    expect(copy).toMatchObject({
      title: 'Rent',
      repeat: null,
      repeatOf: id,
      paidBy: { [me]: 50_000 },
      values: { [me]: 60, [ana]: 40 },
    });
  });

  it('never brings back a copy the user deleted', async () => {
    const { groupId, me } = await pair();
    await runMutation(useSaveExpense, rent(groupId, me));
    await runMutation(useAddRepeats, '2027-01-02');
    await runMutation(useDeleteExpense, (await state()).expenses[0]!.id);

    expect(await runMutation(useAddRepeats, '2027-01-20')).toBe(0);
    expect(await days()).toEqual(['2026-12-01']);
  });

  it('adds nothing for days before repeating was turned on', async () => {
    const { groupId, me } = await pair();
    const old = rent(groupId, me, { date: '2026-06-01', repeat: null });
    const id = await runMutation(useSaveExpense, old);
    await runMutation(useSaveExpense, { ...old, id, repeat: 'monthly' });

    expect(await runMutation(useAddRepeats, '2026-12-05')).toBe(0);
    expect(await runMutation(useAddRepeats, '2027-01-01')).toBe(1);
  });

  it('rests while the group is archived, without catching up afterwards', async () => {
    const { groupId, me } = await pair();
    await runMutation(useSaveExpense, rent(groupId, me));
    await runMutation(useArchiveGroup, { id: groupId, archived: true });
    expect(await runMutation(useAddRepeats, '2027-03-02')).toBe(0);

    on('2027-03-02');
    await runMutation(useArchiveGroup, { id: groupId, archived: false });
    expect(await runMutation(useAddRepeats, '2027-03-02')).toBe(0);
    expect(await runMutation(useAddRepeats, '2027-04-01')).toBe(1);
  });

  it('copies items with their people, and keeps repeating after an edit that leaves it alone', async () => {
    const { groupId, me, ana } = await pair();
    const draft = rent(groupId, me, {
      method: 'items',
      items: [{ name: 'Net', amount: 50_000, people: [ana] }],
    });
    const id = await runMutation(useSaveExpense, draft);
    await runMutation(useSaveExpense, { ...draft, id, title: 'Internet', repeat: undefined });
    await runMutation(useAddRepeats, '2027-01-01');

    const [copy, template] = (await state()).expenses;
    expect(copy).toMatchObject({ title: 'Internet', items: draft.items, repeatOf: id });
    expect(template).toMatchObject({ id, repeat: 'monthly' });
  });

  it('lets a copy move onto the day of another one', async () => {
    const { groupId, me } = await pair();
    await runMutation(useSaveExpense, rent(groupId, me));
    await runMutation(useAddRepeats, '2027-02-10');
    const [february] = (await state()).expenses;

    await runMutation(useSaveExpense, {
      ...rent(groupId, me, { repeat: null }),
      id: february!.id,
      date: '2027-01-01',
    });
    expect(await days()).toEqual(['2027-01-01', '2027-01-01', '2026-12-01']);
  });
});

describe('undo', () => {
  it('puts a deleted expense back exactly as it was', async () => {
    const { groupId, me, ana } = await pair();
    await runMutation(
      useSaveExpense,
      rent(groupId, me, {
        method: 'items',
        items: [{ name: 'Net', amount: 50_000, people: [ana] }],
        note: 'x',
      }),
    );
    const [before] = (await state()).expenses;
    await runMutation(useDeleteExpense, before!.id);
    expect((await state()).expenses).toEqual([]);

    await runMutation(useRestoreExpense, before!);
    expect((await state()).expenses).toEqual([before]);
  });

  it('puts a deleted settle-up back', async () => {
    const { groupId, me, ana } = await pair();
    const id = await runMutation(useSavePayment, {
      id: null,
      groupId,
      fromId: ana,
      toId: me,
      amount: 500,
      date: '2026-12-02',
      note: 'Cash',
    });
    const [before] = (await state()).payments;
    await runMutation(useDeletePayment, id);
    await runMutation(useRestorePayment, before!);
    expect((await state()).payments).toEqual([before]);
  });

  it('refuses an edit of something deleted meanwhile', async () => {
    const { groupId, me, ana } = await pair();
    await expect(runMutation(useSaveExpense, rent(groupId, me, { id: 'gone' }))).rejects.toThrow(
      'This expense no longer exists.',
    );
    await expect(
      runMutation(useSavePayment, {
        id: 'gone',
        groupId,
        fromId: ana,
        toId: me,
        amount: 5,
        date: '2026-12-02',
        note: '',
      }),
    ).rejects.toThrow('This payment no longer exists.');
  });
});
