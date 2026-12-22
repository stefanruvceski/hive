// What recurring rules create, against a real database. "Today" is 15 December 2026.
import { eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import {
  type Entry,
  seedCategories,
  useDeleteEntry,
  useEntries,
  useSaveEntry,
  useSaveRate,
} from './queries';
import {
  generateRecurring,
  isWaitingForRate,
  type RuleDraft,
  useDeleteRule,
  useRecurring,
  useSaveRule,
  useStopRule,
} from './recurring-queries';
import { moneyCategories, moneyEntries, moneyRecurring } from './schema';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

const today = '2026-12-15';
const realTimers = [
  'cancelAnimationFrame',
  'cancelIdleCallback',
  'clearImmediate',
  'clearInterval',
  'clearTimeout',
  'hrtime',
  'nextTick',
  'performance',
  'queueMicrotask',
  'requestAnimationFrame',
  'requestIdleCallback',
  'setImmediate',
  'setInterval',
  'setTimeout',
] as const;

beforeEach(async () => {
  // Only the clock: the queries under test run on real timers.
  jest.useFakeTimers({ now: new Date(2026, 11, 15, 9), doNotFake: [...realTimers] });
  await openTestDatabase();
  seedCategories(getDb());
});

const draft = (over: Partial<RuleDraft> = {}): RuleDraft => ({
  space: 'private',
  businessId: null,
  kind: 'expense',
  amountMinor: 50000,
  currency: 'RSD',
  categoryId: getDb().select().from(moneyCategories).limit(1).get()!.id,
  note: 'rent',
  frequency: 'monthly',
  day: 1,
  startDate: '2026-10-01',
  ...over,
});
const dates = async () => (await readQuery(() => useEntries())).map((e) => e.date).sort();
const onlyRule = async () => (await readQuery(useRecurring))[0]!;
const entryOn = async (date: string) =>
  (await readQuery(() => useEntries())).find((e) => e.date === date)!;
const edit = (entry: Entry, date: string) => ({
  id: entry.id,
  space: entry.space,
  businessId: entry.businessId,
  kind: entry.kind,
  amountMinor: entry.amountMinor,
  currency: entry.currency,
  rate: entry.rate,
  date,
  note: entry.note,
  categoryId: entry.categoryId,
  items: [],
});

describe('recurring entries stay as the user left them (A2, A3)', () => {
  it('does not bring back a deleted entry', async () => {
    await runMutation(useSaveRule, draft());
    generateRecurring(today);
    await runMutation(useDeleteEntry, (await entryOn('2026-11-01')).id);

    expect(generateRecurring(today).created).toBe(0);
    expect(generateRecurring('2027-01-02').created).toBe(1);
    expect(await dates()).toEqual(['2026-10-01', '2026-12-01', '2027-01-01']);
  });

  it('does not post a moved entry twice, and lets it move onto another day of the rule', async () => {
    await runMutation(useSaveRule, draft());
    generateRecurring(today);

    await runMutation(useSaveEntry, edit(await entryOn('2026-11-01'), '2026-12-01'));

    expect(generateRecurring(today).created).toBe(0);
    expect(await dates()).toEqual(['2026-10-01', '2026-12-01', '2026-12-01']);
  });

  it('adds nothing for past months when the day or the frequency changes', async () => {
    await runMutation(useSaveRule, draft());
    generateRecurring(today);
    const { id } = await onlyRule();

    await runMutation(useSaveRule, draft({ id, day: 5 }));
    expect(generateRecurring(today).created).toBe(0);
    await runMutation(useSaveRule, draft({ id, frequency: 'weekly', day: 1 }));
    expect(generateRecurring(today).created).toBe(0);
    // Monday 21 December.
    expect(generateRecurring('2026-12-21').created).toBe(1);
  });

  it('leaves the pause empty when a stopped rule runs again', async () => {
    await runMutation(useSaveRule, draft());
    generateRecurring('2026-10-02');
    const { id } = await onlyRule();
    await runMutation(useStopRule, { id, endDate: '2026-10-02' });
    await runMutation(useStopRule, { id, endDate: null });

    expect(generateRecurring(today).created).toBe(0);
    expect(generateRecurring('2027-01-01').created).toBe(1);
  });
});

describe('rules and entries from before the cursor', () => {
  const makeOld = async (over: Partial<RuleDraft> = {}) => {
    await runMutation(useSaveRule, draft(over));
    generateRecurring('2026-12-02');
    getDb().update(moneyRecurring).set({ generatedThrough: null }).run();
    getDb().update(moneyEntries).set({ occurrenceDate: null }).run();
  };

  it('creates and deletes nothing for the past on the first run after the update', async () => {
    await makeOld();
    // Deleted and moved in the old version: neither may come back.
    getDb().delete(moneyEntries).where(eq(moneyEntries.date, '2026-10-01')).run();
    getDb()
      .update(moneyEntries)
      .set({ date: '2026-11-03' })
      .where(eq(moneyEntries.date, '2026-11-01'))
      .run();

    expect(generateRecurring(today).created).toBe(0);
    expect(await dates()).toEqual(['2026-11-03', '2026-12-01']);
    expect((await onlyRule()).generatedThrough).toBe(today);
    expect((await entryOn('2026-12-01')).occurrenceDate).toBe('2026-12-01');
  });

  it('still creates the entry due today, and not twice', async () => {
    await makeOld({ day: 15 });
    expect(generateRecurring(today).created).toBe(1);
    expect(generateRecurring(today).created).toBe(0);

    // The old version had made today's entry before the update.
    getDb().update(moneyRecurring).set({ generatedThrough: null }).run();
    getDb().update(moneyEntries).set({ occurrenceDate: null }).run();
    expect(generateRecurring(today).created).toBe(0);
  });

  it('keeps the rule day of an old entry whose date is edited before that', async () => {
    await makeOld();
    await runMutation(useSaveEntry, edit(await entryOn('2026-12-01'), '2026-12-04'));
    expect((await entryOn('2026-12-04')).occurrenceDate).toBe('2026-12-01');
  });
});

describe('foreign-currency rules (D6)', () => {
  it('stop at the first day without a recent rate and go on once there is one', async () => {
    await runMutation(useSaveRate, { currency: 'EUR', date: '2026-10-01', rate: 117 });
    await runMutation(useSaveRule, draft({ currency: 'EUR' }));

    const first = generateRecurring(today);
    expect(first.created).toBe(1);
    expect(first.waiting.map((day) => day.date)).toEqual(['2026-11-01', '2026-12-01']);
    expect(isWaitingForRate(await onlyRule(), today)).toBe(true);

    await runMutation(useSaveRate, { currency: 'EUR', date: '2026-10-30', rate: 117.1 });
    await runMutation(useSaveRate, { currency: 'EUR', date: '2026-12-01', rate: 117.2 });
    expect(generateRecurring(today).created).toBe(2);
    expect(isWaitingForRate(await onlyRule(), today)).toBe(false);
    expect((await entryOn('2026-11-01')).rate).toBe(117.1);
  });
});

describe('new and deleted rules', () => {
  it('can start from today without the past entries', async () => {
    await runMutation(useSaveRule, draft({ skipPast: true, startDate: '2020-01-01' }));
    expect(generateRecurring(today).created).toBe(0);
    expect(generateRecurring('2027-01-01').created).toBe(1);
  });

  it('starts today when a rule planned for later is moved to today', async () => {
    await runMutation(useSaveRule, draft({ startDate: '2027-03-15', day: 15 }));
    const { id } = await onlyRule();
    await runMutation(useSaveRule, draft({ id, startDate: today, day: 15 }));
    expect(generateRecurring(today).created).toBe(1);
  });

  it('deletes a rule and keeps what it created', async () => {
    await runMutation(useSaveRule, draft());
    generateRecurring(today);
    await runMutation(useDeleteRule, (await onlyRule()).id);

    expect(await readQuery(useRecurring)).toEqual([]);
    expect(await dates()).toHaveLength(3);
    expect(generateRecurring('2027-02-01').created).toBe(0);
  });
});
