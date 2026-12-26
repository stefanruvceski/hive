import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import type { DbTx } from '@/lib/events';
import { rollback } from '@/lib/optimistic';
import { toIsoDate } from '@/utils/format-date';

import { addRepeats, repeatOfAfterMove, skipRepeatsUntil, writeExpense } from './expense-store';
import {
  type GroupKind,
  type Repeat,
  splitExpenses,
  splitGroups,
  splitItemPeople,
  splitItems,
  splitMembers,
  type SplitMethod,
  splitPayers,
  splitPayments,
  splitPeople,
  splitShares,
} from './schema';
import { isIsoDate } from '../domain/dates';
import { SplitInputError } from '../domain/errors';
import { parseDefault } from '../domain/expense-form';
import { newId } from '../domain/ids';
import { groupBy, myTotals, type Totals } from '../domain/overview';
import { sameName } from '../domain/people';
import { throughAfterSave } from '../domain/repeat';
import { type ExpenseItem, type ExpenseLike, isOpenEqual, problem } from '../domain/splits';

export type Person = typeof splitPeople.$inferSelect;
export type Group = typeof splitGroups.$inferSelect & { members: string[] };
export type Expense = typeof splitExpenses.$inferSelect & ExpenseLike;
export type Payment = typeof splitPayments.$inferSelect;

/** Everything Split keeps. Small by nature (one person's shared costs), so it is read in one go. */
export type SplitState = {
  me: Person | null;
  people: Person[];
  groups: Group[];
  /** Newest first. */
  expenses: Expense[];
  /** Newest first. */
  payments: Payment[];
};

// Hierarchical key factory — every key for this module comes from here (07 §1).
export const splitKeys = {
  all: ['split'] as const,
  state: () => [...splitKeys.all, 'state'] as const,
  totals: () => [...splitKeys.all, 'totals'] as const,
  simplify: () => [...splitKeys.all, 'simplify'] as const,
};

const byNewest = <T extends { date: string; createdAt: string }>(a: T, b: T) =>
  b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

type Children = {
  payers: readonly (typeof splitPayers.$inferSelect)[];
  shares: readonly (typeof splitShares.$inferSelect)[];
  items: readonly (typeof splitItems.$inferSelect)[];
  itemPeople: readonly (typeof splitItemPeople.$inferSelect)[];
};

type ExpenseChildren = {
  paidBy: Record<string, number>;
  values: Record<string, number>;
  items: ExpenseItem[];
};

/**
 * Looks up an expense's payers, shares and items. Filled in one pass over the rows: there are
 * several for every expense, and Home waits for this.
 */
function childrenOf({ payers, shares, items, itemPeople }: Children) {
  const all = new Map<string, ExpenseChildren>();
  const of = (expenseId: string): ExpenseChildren => {
    const known = all.get(expenseId);
    if (known) return known;
    const none = { paidBy: {}, values: {}, items: [] };
    all.set(expenseId, none);
    return none;
  };
  for (const { expenseId, personId, amountMinor } of payers) {
    of(expenseId).paidBy[personId] = amountMinor;
  }
  for (const { expenseId, personId, value } of shares) of(expenseId).values[personId] = value;
  const peopleOf = groupBy(itemPeople, (p) => p.itemId);
  for (const { id, expenseId, name, amountMinor } of items) {
    const people = (peopleOf.get(id) ?? []).map((p) => p.personId);
    of(expenseId).items.push({ name, amount: amountMinor, people });
  }
  return of;
}

function readState(): SplitState {
  const db = getDb();
  const people = db.select().from(splitPeople).orderBy(asc(splitPeople.createdAt)).all();
  const membersOf = groupBy(
    db.select().from(splitMembers).orderBy(asc(splitMembers.position)).all(),
    (m) => m.groupId,
  );
  const groups = db
    .select()
    .from(splitGroups)
    .orderBy(asc(splitGroups.createdAt))
    .all()
    .map((g) => ({ ...g, members: (membersOf.get(g.id) ?? []).map((m) => m.personId) }));
  const children = childrenOf({
    payers: db.select().from(splitPayers).all(),
    shares: db.select().from(splitShares).all(),
    items: db.select().from(splitItems).orderBy(asc(splitItems.position)).all(),
    itemPeople: db.select().from(splitItemPeople).all(),
  });
  const expenses = db
    .select()
    .from(splitExpenses)
    .all()
    .map((e): Expense => ({ ...e, amount: e.amountMinor, ...children(e.id) }))
    .sort(byNewest);
  const payments = db.select().from(splitPayments).all().sort(byNewest);
  return { me: people.find((p) => p.isMe) ?? null, people, groups, expenses, payments };
}

export const splitStateQuery = () =>
  queryOptions({ queryKey: splitKeys.state(), queryFn: async () => readState() });

export function useSplitState() {
  return useQuery(splitStateQuery());
}

/** What Home's Today section shows of Split. */
export type SplitTotals = { totals: Totals | null; groups: number };

/**
 * My totals over the groups in use, for Home. Balances need every expense of a group, so this reads
 * them all, but only the numbers, only of groups that are not archived, and works them out once per
 * read instead of on each draw.
 */
function readTotals(): SplitTotals {
  const db = getDb();
  const live = isNull(splitGroups.archivedAt);
  const groups = db.select().from(splitGroups).where(live).all();
  const me = db.select().from(splitPeople).where(eq(splitPeople.isMe, true)).get();
  if (!me || groups.length === 0) return { totals: null, groups: groups.length };
  const groupIds = db.select({ id: splitGroups.id }).from(splitGroups).where(live);
  const expenseIds = db
    .select({ id: splitExpenses.id })
    .from(splitExpenses)
    .where(inArray(splitExpenses.groupId, groupIds));
  const itemIds = db
    .select({ id: splitItems.id })
    .from(splitItems)
    .where(inArray(splitItems.expenseId, expenseIds));
  const membersOf = groupBy(
    db
      .select()
      .from(splitMembers)
      .where(inArray(splitMembers.groupId, groupIds))
      .orderBy(asc(splitMembers.position))
      .all(),
    (m) => m.groupId,
  );
  const children = childrenOf({
    // As they were entered, like `readState`: a cent that can't be divided goes to the first of
    // equals, and Home must say the same as Split.
    payers: db
      .select()
      .from(splitPayers)
      .where(inArray(splitPayers.expenseId, expenseIds))
      .orderBy(sql`rowid`)
      .all(),
    shares: db
      .select()
      .from(splitShares)
      .where(inArray(splitShares.expenseId, expenseIds))
      .orderBy(sql`rowid`)
      .all(),
    items: db
      .select()
      .from(splitItems)
      .where(inArray(splitItems.expenseId, expenseIds))
      .orderBy(asc(splitItems.position))
      .all(),
    itemPeople: db
      .select()
      .from(splitItemPeople)
      .where(inArray(splitItemPeople.itemId, itemIds))
      .all(),
  });
  const expenses = db
    .select({
      id: splitExpenses.id,
      groupId: splitExpenses.groupId,
      amount: splitExpenses.amountMinor,
      rate: splitExpenses.rate,
      method: splitExpenses.method,
    })
    .from(splitExpenses)
    .where(inArray(splitExpenses.groupId, groupIds))
    .all()
    .map((e) => ({ ...e, ...children(e.id) }));
  const payments = db
    .select()
    .from(splitPayments)
    .where(inArray(splitPayments.groupId, groupIds))
    .all();
  const withMembers = groups.map((g) => ({
    ...g,
    members: (membersOf.get(g.id) ?? []).map((m) => m.personId),
  }));
  return { totals: myTotals(withMembers, expenses, payments, me.id), groups: groups.length };
}

export const splitTotalsQuery = () =>
  queryOptions({
    queryKey: splitKeys.totals(),
    queryFn: async () => {
      // The one widget that needs its app's whole history: the others show their numbers first.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      return readTotals();
    },
  });

export function useSplitTotals() {
  return useQuery(splitTotalsQuery());
}

const now = () => new Date().toISOString();

/** The phone owner's person row ("You"), created on first use. */
function ensureMe(tx: DbTx): string {
  const me = tx.select().from(splitPeople).where(eq(splitPeople.isMe, true)).get();
  if (me) return me.id;
  const id = newId();
  tx.insert(splitPeople).values({ id, name: 'You', isMe: true, createdAt: now() }).run();
  return id;
}

function useSplitMutation<T, R = void>(write: (tx: DbTx, input: T) => R) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: T): Promise<R> => getDb().transaction((tx) => write(tx, input)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: splitKeys.all }),
  });
}

/** The person called `name`, or a new one: typing a name again never makes a second Ana. */
function personNamed(tx: DbTx, name: string, createdAt: string): string {
  const known = sameName(tx.select().from(splitPeople).all(), name);
  if (known) return known.id;
  const id = newId();
  tx.insert(splitPeople).values({ id, name, isMe: false, createdAt }).run();
  return id;
}

export type NewPartner = { name: string; currency: string };

/** The two-person group "You & <name>", adding them if they are new. Returns the group id. */
export function useAddPartner() {
  return useSplitMutation((tx, input: NewPartner): string => {
    const name = input.name.trim();
    if (!name) throw new SplitInputError('Enter a name.');
    const me = ensureMe(tx);
    const groupId = newId();
    const createdAt = now();
    const personId = personNamed(tx, name, createdAt);
    tx.insert(splitGroups)
      .values({
        id: groupId,
        name: `You & ${name}`,
        kind: 'couple',
        currency: input.currency,
        createdAt,
      })
      .run();
    tx.insert(splitMembers)
      .values([
        { groupId, personId: me, position: 0 },
        { groupId, personId, position: 1 },
      ])
      .run();
    return groupId;
  });
}

export function useRenamePerson() {
  return useSplitMutation((tx, input: { id: string; name: string }) => {
    const name = input.name.trim();
    if (!name) throw new SplitInputError('Enter a name.');
    const others = tx.select().from(splitPeople).where(ne(splitPeople.id, input.id)).all();
    const taken = sameName(others, name);
    if (taken) throw new SplitInputError(`You already have someone called ${taken.name}.`);
    tx.update(splitPeople).set({ name }).where(eq(splitPeople.id, input.id)).run();
  });
}

const inUse = 'They are in a group, so they can’t be deleted.';

/** Removes someone who is in no group and on no expense or settle-up. */
export function useDeletePerson() {
  return useSplitMutation((tx, id: string) => {
    const person = tx.select().from(splitPeople).where(eq(splitPeople.id, id)).get();
    if (!person) return;
    if (person.isMe || groupIdsOf(tx, id).size > 0) throw new SplitInputError(inUse);
    tx.delete(splitPeople).where(eq(splitPeople.id, id)).run();
  });
}

/** The groups someone is a member of, or has rows in. */
function groupIdsOf(tx: DbTx, personId: string): Set<string> {
  const out = new Set<string>();
  for (const group of tx.select({ id: splitGroups.id }).from(splitGroups).all()) {
    if (memberIds(tx, group.id).includes(personId) || usedIn(tx, group.id).includes(personId))
      out.add(group.id);
  }
  return out;
}

const memberIds = (tx: DbTx, groupId: string): string[] =>
  tx
    .select({ personId: splitMembers.personId })
    .from(splitMembers)
    .where(eq(splitMembers.groupId, groupId))
    .orderBy(asc(splitMembers.position))
    .all()
    .map((m) => m.personId);

/**
 * The same person entered twice: `fromId`'s groups, expenses and settle-ups become `intoId`'s and
 * `fromId` is removed. Only for people with no group in common, so no expense has both and every
 * balance stays exactly what it was.
 */
export function useMergePeople() {
  return useSplitMutation((tx, { fromId, intoId }: { fromId: string; intoId: string }) => {
    const two = tx
      .select()
      .from(splitPeople)
      .where(inArray(splitPeople.id, [fromId, intoId]))
      .all();
    if (two.length !== 2 || two.some((p) => p.isMe))
      throw new SplitInputError('Pick someone else to merge with.');
    const into = groupIdsOf(tx, intoId);
    const from = groupIdsOf(tx, fromId);
    if ([...from].some((id) => into.has(id)))
      throw new SplitInputError('They share a group, so they can’t be merged.');
    const to = { personId: intoId };
    tx.update(splitMembers).set(to).where(eq(splitMembers.personId, fromId)).run();
    tx.update(splitPayers).set(to).where(eq(splitPayers.personId, fromId)).run();
    tx.update(splitShares).set(to).where(eq(splitShares.personId, fromId)).run();
    tx.update(splitItemPeople).set(to).where(eq(splitItemPeople.personId, fromId)).run();
    tx.update(splitPayments).set({ fromId: intoId }).where(eq(splitPayments.fromId, fromId)).run();
    tx.update(splitPayments).set({ toId: intoId }).where(eq(splitPayments.toId, fromId)).run();
    for (const group of tx.select().from(splitGroups).all()) {
      const defaults = from.has(group.id) && parseDefault(group.defaultValues, [fromId]);
      if (!defaults || defaults[fromId] === undefined) continue;
      const all = JSON.parse(group.defaultValues ?? '{}') as Record<string, number>;
      const renamed = Object.entries(all).map(([id, v]) => [id === fromId ? intoId : id, v]);
      tx.update(splitGroups)
        .set({ defaultValues: JSON.stringify(Object.fromEntries(renamed)) })
        .where(eq(splitGroups.id, group.id))
        .run();
    }
    tx.delete(splitPeople).where(eq(splitPeople.id, fromId)).run();
  });
}

export type GroupDraft = {
  id: string | null;
  name: string;
  kind: GroupKind;
  currency: string;
  simplify: boolean;
  /** Existing people by id. */
  memberIds: string[];
  /** New people to add to the group, by name. */
  newNames: string[];
  defaultMethod: SplitMethod | null;
  defaultValues: Record<string, number> | null;
  /** The default split's value for each of `newNames`, in the same order. */
  newDefaults?: readonly number[];
};

/** Creates or updates a group, adding the new people it names. Returns the group id. */
export function useSaveGroup() {
  return useSplitMutation((tx, draft: GroupDraft): string => {
    const name = draft.name.trim();
    if (!name) throw new SplitInputError('Name the group.');
    const me = ensureMe(tx);
    const createdAt = now();
    const defaults = draft.defaultValues ? { ...draft.defaultValues } : null;
    const added = draft.newNames.flatMap((typed, i) => {
      const newName = typed.trim();
      if (!newName) return [];
      const personId = personNamed(tx, newName, createdAt);
      const value = draft.newDefaults?.[i];
      if (defaults && value !== undefined) defaults[personId] = value;
      return [personId];
    });
    const members = [...new Set([me, ...draft.memberIds, ...added])];
    if (members.length < 2) throw new SplitInputError('A group needs at least two people.');
    const values = {
      name,
      kind: draft.kind,
      currency: draft.currency,
      simplify: draft.simplify,
      defaultMethod: draft.defaultMethod,
      defaultValues: defaults ? JSON.stringify(defaults) : null,
    };
    const id = draft.id ?? newId();
    if (draft.id) {
      const before = tx.select().from(splitGroups).where(eq(splitGroups.id, id)).get();
      if (!before) throw new SplitInputError('This group no longer exists.');
      // Its amounts are stored in the group's currency: another one would relabel them, not convert.
      if (before.currency !== draft.currency && hasRows(tx, id))
        throw new SplitInputError('The currency is fixed once a group has expenses or payments.');
      tx.update(splitGroups).set(values).where(eq(splitGroups.id, id)).run();
      const known = memberIds(tx, id);
      if (known.some((m) => !members.includes(m)) || members.some((m) => !known.includes(m)))
        fixOpenShares(tx, id);
      // Someone with expenses in the group stays a member, so no balance loses a person.
      const used = new Set(usedIn(tx, id));
      for (const m of tx.select().from(splitMembers).where(eq(splitMembers.groupId, id)).all()) {
        if (used.has(m.personId) && !members.includes(m.personId)) members.push(m.personId);
      }
      tx.delete(splitMembers).where(eq(splitMembers.groupId, id)).run();
    } else {
      tx.insert(splitGroups)
        .values({ id, ...values, createdAt })
        .run();
    }
    tx.insert(splitMembers)
      .values(members.map((personId, position) => ({ groupId: id, personId, position })))
      .run();
    return id;
  });
}

const hasRows = (tx: DbTx, groupId: string): boolean =>
  tx
    .select({ id: splitExpenses.id })
    .from(splitExpenses)
    .where(eq(splitExpenses.groupId, groupId))
    .get() !== undefined ||
  tx
    .select({ id: splitPayments.id })
    .from(splitPayments)
    .where(eq(splitPayments.groupId, groupId))
    .get() !== undefined;

/**
 * Older versions saved an equal split with nobody ticked as "everyone", which would follow whoever
 * joins or leaves the group. Before the members change, those expenses get the people they are split
 * between today written down, so what everyone owes for them stays the same.
 */
function fixOpenShares(tx: DbTx, groupId: string): void {
  tx.run(sql`
    INSERT INTO split_shares (expense_id, person_id, value)
    SELECT e.id, m.person_id, 1
    FROM split_expenses e JOIN split_members m ON m.group_id = e.group_id
    WHERE e.group_id = ${groupId} AND e.method = 'equal'
      AND NOT EXISTS (SELECT 1 FROM split_shares s WHERE s.expense_id = e.id AND s.value > 0)
    ORDER BY e.id, m.position
    ON CONFLICT (expense_id, person_id) DO UPDATE SET value = 1`);
}

/** People who paid, share, had an item or were paid in a group. */
function usedIn(tx: DbTx, groupId: string): string[] {
  // Subqueries, not a list of ids: a long-running group can have more expenses than SQLite takes
  // bound variables in one statement.
  const expenseIds = tx
    .select({ id: splitExpenses.id })
    .from(splitExpenses)
    .where(eq(splitExpenses.groupId, groupId));
  const itemIds = tx
    .select({ id: splitItems.id })
    .from(splitItems)
    .where(inArray(splitItems.expenseId, expenseIds));
  const ids = new Set<string>();
  for (const p of tx
    .select({ personId: splitPayers.personId })
    .from(splitPayers)
    .where(inArray(splitPayers.expenseId, expenseIds))
    .all())
    ids.add(p.personId);
  for (const s of tx
    .select({ personId: splitShares.personId })
    .from(splitShares)
    .where(inArray(splitShares.expenseId, expenseIds))
    .all())
    ids.add(s.personId);
  for (const p of tx
    .select({ personId: splitItemPeople.personId })
    .from(splitItemPeople)
    .where(inArray(splitItemPeople.itemId, itemIds))
    .all())
    ids.add(p.personId);
  for (const p of tx.select().from(splitPayments).where(eq(splitPayments.groupId, groupId)).all()) {
    ids.add(p.fromId);
    ids.add(p.toId);
  }
  return [...ids];
}

/** The simplify toggle, applied at once (optimistic) so the debts list switches immediately. */
export function useSetSimplify() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: splitKeys.simplify(),
    mutationFn: async (input: { groupId: string; simplify: boolean }) => {
      getDb()
        .update(splitGroups)
        .set({ simplify: input.simplify })
        .where(eq(splitGroups.id, input.groupId))
        .run();
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: splitKeys.state() });
      const before = queryClient.getQueryData<SplitState>(splitKeys.state());
      if (before) {
        queryClient.setQueryData<SplitState>(splitKeys.state(), {
          ...before,
          groups: before.groups.map((g) =>
            g.id === input.groupId ? { ...g, simplify: input.simplify } : g,
          ),
        });
      }
      return { before };
    },
    onError: (_error, _input, context) => {
      rollback(queryClient, splitKeys.state(), splitKeys.simplify(), context?.before);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: splitKeys.all }),
  });
}

export function useArchiveGroup() {
  return useSplitMutation((tx, input: { id: string; archived: boolean }) => {
    tx.update(splitGroups)
      .set({ archivedAt: input.archived ? now() : null })
      .where(eq(splitGroups.id, input.id))
      .run();
    // Repeating expenses rest while a group is archived. They carry on from today, without adding
    // the months in between all at once.
    if (!input.archived) skipRepeatsUntil(tx, input.id, toIsoDate(new Date()));
  });
}

/** Deletes a group with its expenses and settle-ups (cascade). */
export function useDeleteGroup() {
  return useSplitMutation((tx, id: string) => {
    tx.delete(splitGroups).where(eq(splitGroups.id, id)).run();
  });
}

export type ExpenseDraft = {
  id: string | null;
  groupId: string;
  title: string;
  amount: number;
  currency: string;
  rate: number;
  date: string;
  category: string;
  method: SplitMethod;
  paidBy: Record<string, number>;
  values: Record<string, number>;
  items: ExpenseItem[];
  note: string;
  /** How often it comes back; left out, it stays as it was (a new one doesn't repeat). */
  repeat?: Repeat | null;
};

/** Creates or replaces an expense with its payers, shares and items. Returns its id. */
export function useSaveExpense() {
  return useSplitMutation((tx, d: ExpenseDraft): string => {
    // The form checks this too; the write refuses an expense that does not add up all the same.
    const members = memberIds(tx, d.groupId);
    const wrong = problem(d, members);
    if (wrong) throw new SplitInputError(wrong);
    if (!isIsoDate(d.date)) throw new SplitInputError('Pick a date.');
    const before = d.id
      ? tx.select().from(splitExpenses).where(eq(splitExpenses.id, d.id)).get()
      : null;
    if (before === undefined) throw new SplitInputError('This expense no longer exists.');
    const repeat = d.repeat === undefined ? (before?.repeat ?? null) : d.repeat;
    const id = d.id ?? newId();
    writeExpense(tx, {
      id,
      groupId: d.groupId,
      title: d.title.trim(),
      amountMinor: d.amount,
      currency: d.currency,
      rate: d.rate,
      date: d.date,
      category: d.category,
      method: d.method,
      note: d.note.trim(),
      repeat,
      repeatOf: before ? repeatOfAfterMove(tx, before, d.date) : null,
      repeatThrough: throughAfterSave(
        before ? { repeat: before.repeat, through: before.repeatThrough } : null,
        repeat,
        toIsoDate(new Date()),
      ),
      createdAt: before?.createdAt ?? now(),
      paidBy: d.paidBy,
      // Everyone is written down, so nobody who joins later gets a part of an old expense.
      values: isOpenEqual(d) ? Object.fromEntries(members.map((m) => [m, 1])) : d.values,
      items: d.items,
    });
    return id;
  });
}

export function useDeleteExpense() {
  return useSplitMutation((tx, id: string) => {
    tx.delete(splitExpenses).where(eq(splitExpenses.id, id)).run();
  });
}

/** Undo for a delete: puts the expense back exactly as it was. */
export function useRestoreExpense() {
  return useSplitMutation((tx, { amount: _amount, ...expense }: Expense) => {
    writeExpense(tx, expense);
  });
}

/**
 * Adds the copies every repeating expense owes up to `today` and returns how many. Safe to run
 * twice: a template remembers how far it got, so a copy the user deleted never comes back.
 */
export function useAddRepeats() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (today: string): Promise<number> =>
      getDb().transaction((tx) => addRepeats(tx, today)),
    onSuccess: async (added) => {
      if (added > 0) await queryClient.invalidateQueries({ queryKey: splitKeys.all });
    },
  });
}

export type PaymentDraft = {
  id: string | null;
  groupId: string;
  fromId: string;
  toId: string;
  amount: number;
  date: string;
  note: string;
};

/** Records (or edits) a settle-up. */
export function useSavePayment() {
  return useSplitMutation((tx, d: PaymentDraft): string => {
    if (d.fromId === d.toId) throw new SplitInputError('Pick two different people.');
    if (d.amount <= 0) throw new SplitInputError('Enter an amount.');
    const members = memberIds(tx, d.groupId);
    if (!members.includes(d.fromId) || !members.includes(d.toId))
      throw new SplitInputError('Pick people who are in this group.');
    const row = {
      groupId: d.groupId,
      fromId: d.fromId,
      toId: d.toId,
      amountMinor: d.amount,
      date: d.date,
      note: d.note.trim(),
    };
    if (d.id) {
      const { changes } = tx.update(splitPayments).set(row).where(eq(splitPayments.id, d.id)).run();
      if (changes === 0) throw new SplitInputError('This payment no longer exists.');
      return d.id;
    }
    const id = newId();
    tx.insert(splitPayments)
      .values({ id, ...row, createdAt: now() })
      .run();
    return id;
  });
}

export function useDeletePayment() {
  return useSplitMutation((tx, id: string) => {
    tx.delete(splitPayments).where(eq(splitPayments.id, id)).run();
  });
}

/** Undo for a delete: puts the settle-up back exactly as it was. */
export function useRestorePayment() {
  return useSplitMutation((tx, payment: Payment) => {
    tx.insert(splitPayments).values(payment).run();
  });
}
