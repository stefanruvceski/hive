import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asc, eq, inArray } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import type { DbTx } from '@/lib/events';

import {
  type GroupKind,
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
import { SplitInputError } from '../domain/errors';
import { newId } from '../domain/ids';
import { type ExpenseItem, type ExpenseLike, problem } from '../domain/splits';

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
};

const byNewest = <T extends { date: string; createdAt: string }>(a: T, b: T) =>
  b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

function readState(): SplitState {
  const db = getDb();
  const people = db.select().from(splitPeople).orderBy(asc(splitPeople.createdAt)).all();
  const members = db.select().from(splitMembers).orderBy(asc(splitMembers.position)).all();
  const groups = db
    .select()
    .from(splitGroups)
    .orderBy(asc(splitGroups.createdAt))
    .all()
    .map((g) => ({
      ...g,
      members: members.filter((m) => m.groupId === g.id).map((m) => m.personId),
    }));
  const payers = db.select().from(splitPayers).all();
  const shares = db.select().from(splitShares).all();
  const items = db.select().from(splitItems).orderBy(asc(splitItems.position)).all();
  const itemPeople = db.select().from(splitItemPeople).all();
  const expenses = db
    .select()
    .from(splitExpenses)
    .all()
    .map((e): Expense => ({
      ...e,
      amount: e.amountMinor,
      paidBy: Object.fromEntries(
        payers.filter((p) => p.expenseId === e.id).map((p) => [p.personId, p.amountMinor]),
      ),
      values: Object.fromEntries(
        shares.filter((s) => s.expenseId === e.id).map((s) => [s.personId, s.value]),
      ),
      items: items
        .filter((i) => i.expenseId === e.id)
        .map((i) => ({
          name: i.name,
          amount: i.amountMinor,
          people: itemPeople.filter((p) => p.itemId === i.id).map((p) => p.personId),
        })),
    }))
    .sort(byNewest);
  const payments = db.select().from(splitPayments).all().sort(byNewest);
  return { me: people.find((p) => p.isMe) ?? null, people, groups, expenses, payments };
}

export const splitStateQuery = () =>
  queryOptions({ queryKey: splitKeys.state(), queryFn: async () => readState() });

export function useSplitState() {
  return useQuery(splitStateQuery());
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

export type NewPartner = { name: string; currency: string };

/** Adds a person and the two-person group "You & <name>" with them. Returns the group id. */
export function useAddPartner() {
  return useSplitMutation((tx, input: NewPartner): string => {
    const name = input.name.trim();
    if (!name) throw new SplitInputError('Enter a name.');
    const me = ensureMe(tx);
    const personId = newId();
    const groupId = newId();
    const createdAt = now();
    tx.insert(splitPeople).values({ id: personId, name, isMe: false, createdAt }).run();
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
    tx.update(splitPeople).set({ name }).where(eq(splitPeople.id, input.id)).run();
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
};

/** Creates or updates a group, adding the new people it names. Returns the group id. */
export function useSaveGroup() {
  return useSplitMutation((tx, draft: GroupDraft): string => {
    const name = draft.name.trim();
    if (!name) throw new SplitInputError('Name the group.');
    const me = ensureMe(tx);
    const createdAt = now();
    const added = draft.newNames
      .map((n) => n.trim())
      .filter(Boolean)
      .map((n) => {
        const id = newId();
        tx.insert(splitPeople).values({ id, name: n, isMe: false, createdAt }).run();
        return id;
      });
    const members = [...new Set([me, ...draft.memberIds, ...added])];
    if (members.length < 2) throw new SplitInputError('A group needs at least two people.');
    const values = {
      name,
      kind: draft.kind,
      currency: draft.currency,
      simplify: draft.simplify,
      defaultMethod: draft.defaultMethod,
      defaultValues: draft.defaultValues ? JSON.stringify(draft.defaultValues) : null,
    };
    const id = draft.id ?? newId();
    if (draft.id) {
      tx.update(splitGroups).set(values).where(eq(splitGroups.id, id)).run();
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
      if (context?.before) queryClient.setQueryData(splitKeys.state(), context.before);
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
};

/** Creates or replaces an expense with its payers, shares and items. Returns its id. */
export function useSaveExpense() {
  return useSplitMutation((tx, d: ExpenseDraft): string => {
    // The form checks this too; the write refuses an expense that does not add up all the same.
    const members = tx
      .select({ personId: splitMembers.personId })
      .from(splitMembers)
      .where(eq(splitMembers.groupId, d.groupId))
      .all()
      .map((m) => m.personId);
    const wrong = problem({ ...d, paidBy: d.paidBy, values: d.values }, members);
    if (wrong) throw new SplitInputError(wrong);
    const id = d.id ?? newId();
    const row = {
      groupId: d.groupId,
      title: d.title.trim(),
      amountMinor: d.amount,
      currency: d.currency,
      rate: d.rate,
      date: d.date,
      category: d.category,
      method: d.method,
      note: d.note.trim(),
    };
    if (d.id) {
      tx.update(splitExpenses).set(row).where(eq(splitExpenses.id, id)).run();
      tx.delete(splitPayers).where(eq(splitPayers.expenseId, id)).run();
      tx.delete(splitShares).where(eq(splitShares.expenseId, id)).run();
      tx.delete(splitItems).where(eq(splitItems.expenseId, id)).run();
    } else {
      tx.insert(splitExpenses)
        .values({ id, ...row, createdAt: now() })
        .run();
    }
    const payers = Object.entries(d.paidBy).filter(([, v]) => v !== 0);
    if (payers.length > 0) {
      tx.insert(splitPayers)
        .values(payers.map(([personId, amountMinor]) => ({ expenseId: id, personId, amountMinor })))
        .run();
    }
    const shares = Object.entries(d.values);
    if (d.method !== 'items' && shares.length > 0) {
      tx.insert(splitShares)
        .values(shares.map(([personId, value]) => ({ expenseId: id, personId, value })))
        .run();
    }
    if (d.method === 'items') {
      d.items.forEach((item, position) => {
        const itemId = newId();
        tx.insert(splitItems)
          .values({
            id: itemId,
            expenseId: id,
            name: item.name.trim(),
            amountMinor: item.amount,
            position,
          })
          .run();
        if (item.people.length > 0) {
          tx.insert(splitItemPeople)
            .values(item.people.map((personId) => ({ itemId, personId })))
            .run();
        }
      });
    }
    return id;
  });
}

export function useDeleteExpense() {
  return useSplitMutation((tx, id: string) => {
    tx.delete(splitExpenses).where(eq(splitExpenses.id, id)).run();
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
    const row = {
      groupId: d.groupId,
      fromId: d.fromId,
      toId: d.toId,
      amountMinor: d.amount,
      date: d.date,
      note: d.note.trim(),
    };
    if (d.id) {
      tx.update(splitPayments).set(row).where(eq(splitPayments.id, d.id)).run();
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
