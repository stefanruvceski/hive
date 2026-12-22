// What each app offers to the search across apps, from the real database.
import { getDb } from '@/lib/db/client';
import { coreBusinesses } from '@/lib/db/schema';
import { openTestDatabase } from '@/lib/db/testing';

import { habitsHabits, habitsTodos } from './habits/data/schema';
import { habitsSearchRows } from './habits/data/search-rows';
import { moneyEntries } from './money/data/schema';
import { moneySearchRows } from './money/data/search-rows';
import { splitExpenses, splitGroups, splitPeople } from './split/data/schema';
import { splitSearchRows } from './split/data/search-rows';
import { walletCards, walletReceiptItems, walletReceipts } from './wallet/data/schema';
import { walletSearchRows } from './wallet/data/search-rows';
import { defaultCardColor } from './wallet/domain/card-colors';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

beforeEach(() => openTestDatabase());

const createdAt = '2026-12-01T10:00:00.000Z';

it('finds habits that are not archived, and to-dos', () => {
  const habit = { emoji: '💧', timeOfDay: 'anytime' as const, createdAt: '2026-12-01' };
  getDb()
    .insert(habitsHabits)
    .values([
      { ...habit, id: 'h1', name: 'Water', position: 0 },
      { ...habit, id: 'h2', name: 'Old', position: 1, archivedAt: '2026-12-02' },
    ])
    .run();
  getDb()
    .insert(habitsTodos)
    .values({ id: 't1', title: 'Call', date: '2026-12-20', position: 2, createdAt: '2026-12-01' })
    .run();

  expect(habitsSearchRows()).toEqual([
    expect.objectContaining({
      id: 'h1',
      title: '💧 Water',
      href: { pathname: '/habits/details/[id]', params: { id: 'h1' } },
    }),
    expect.objectContaining({ id: 't1', title: 'Call', date: '2026-12-20', detail: 'To-do' }),
  ]);
});

it('finds entries once: no receipt lines, and one half of a payout', () => {
  getDb().insert(coreBusinesses).values({ id: 'b1', name: 'Shop', pib: '1', createdAt }).run();
  const entry = {
    space: 'private' as const,
    kind: 'expense' as const,
    amountMinor: 123_450,
    currency: 'RSD',
    amountRsdMinor: 123_450,
    date: '2026-12-10',
    createdAt,
  };
  getDb()
    .insert(moneyEntries)
    .values([
      { ...entry, id: 'e1', note: 'Lunch' },
      { ...entry, id: 'e2', note: 'Maxi', source: 'wallet', sourceRef: 'wallet:r1:0' },
      { ...entry, id: 'p:private', kind: 'payout', pairId: 'p' },
      { ...entry, id: 'p:business', kind: 'payout', pairId: 'p', space: 'business' },
    ])
    .run();

  const rows = moneySearchRows();
  expect(rows.map((row) => row.id)).toEqual(['e1', 'p:private']);
  expect(rows[0]).toMatchObject({ title: 'Lunch', detail: '1.234,50 RSD' });
  expect(rows[0]?.text).toContain('1234.50');
  expect(rows[1]?.title).toBe('Payout');
});

it('finds cards by number and receipts by what was bought', () => {
  getDb()
    .insert(walletCards)
    .values({
      id: 'c1',
      name: 'Maxi',
      number: '4006381333931',
      format: 'EAN_13',
      color: defaultCardColor,
      addedAt: 1,
    })
    .run();
  getDb()
    .insert(walletReceipts)
    .values({
      id: 'r1',
      url: 'https://example.com',
      sourceKey: 'r1',
      status: 'ok',
      shop: 'Pekara 1',
      total: 30_000,
      time: '2026-12-10T12:00:00',
      addedAt: 1,
    })
    .run();
  getDb()
    .insert(walletReceiptItems)
    .values({
      id: 'i1',
      receiptId: 'r1',
      position: 0,
      name: 'Бурек',
      quantity: 1,
      unitPrice: 30_000,
      total: 30_000,
    })
    .run();

  const [card, receipt] = walletSearchRows();
  expect(card?.text).toContain('4006381333931');
  expect(receipt).toMatchObject({ detail: '300,00 RSD', date: '2026-12-10' });
  expect(receipt?.text).toContain('burek');
});

it('finds groups, people other than the user, and expenses', () => {
  getDb()
    .insert(splitPeople)
    .values([
      { id: 'me', name: 'You', isMe: true, createdAt },
      { id: 'ana', name: 'Ana', createdAt },
    ])
    .run();
  getDb()
    .insert(splitGroups)
    .values({ id: 'g1', name: 'Trip', kind: 'trip', currency: 'EUR', createdAt })
    .run();
  getDb()
    .insert(splitExpenses)
    .values({
      id: 'x1',
      groupId: 'g1',
      title: 'Dinner',
      amountMinor: 1250,
      currency: 'EUR',
      date: '2026-12-10',
      category: 'Food',
      method: 'equal',
      createdAt,
    })
    .run();

  expect(splitSearchRows()).toEqual([
    expect.objectContaining({ id: 'g1', detail: 'Group' }),
    expect.objectContaining({ id: 'ana', detail: 'Person' }),
    expect.objectContaining({
      id: 'x1',
      detail: '12,50 EUR',
      href: { pathname: '/split/expense', params: { groupId: 'g1', id: 'x1' } },
    }),
  ]);
});
