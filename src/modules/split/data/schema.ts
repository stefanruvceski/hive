import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

// Split tables. Every table name starts with `split_` so modules never collide in hive.db.
// After changing this file run `pnpm db:generate` and commit the new migration (07 §8).
// Amounts are integer minor units (cents/para), never floats. A group keeps its balances in its
// own currency; an expense in another currency stores its own amount and the rate it was taken at.

/** Stored by value — never rename. */
export const groupKinds = ['couple', 'trip', 'home', 'other'] as const;
export type GroupKind = (typeof groupKinds)[number];

/**
 * How an expense is shared. The per-person input lives in `split_shares.value`:
 * equal (1 = included), exact (minor units), percent (0–100), shares (weight), adjust (± minor units
 * on top of an equal part); items uses `split_items` and shares what is left (tax, tip) pro rata.
 */
export const splitMethods = ['equal', 'exact', 'percent', 'shares', 'adjust', 'items'] as const;
export type SplitMethod = (typeof splitMethods)[number];

export const repeats = ['weekly', 'fortnightly', 'monthly', 'yearly'] as const;
export type Repeat = (typeof repeats)[number];

/** Someone money is shared with. Exactly one row is the phone's owner (`isMe`). */
export const splitPeople = sqliteTable('split_people', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  isMe: integer('is_me', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
});

/** People who share costs: two to start with (`couple`), any number for a trip or a flat. */
export const splitGroups = sqliteTable('split_groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  kind: text('kind', { enum: groupKinds }).notNull(),
  currency: text('currency').notNull(),
  /** Settle with as few transfers as possible (A owes B, B owes C → A pays C). */
  simplify: integer('simplify', { mode: 'boolean' }).notNull().default(true),
  /** The split new expenses start from (e.g. 60/40); null = equally among everyone. */
  defaultMethod: text('default_method', { enum: splitMethods }),
  /** JSON `{ [personId]: value }` for `defaultMethod`. */
  defaultValues: text('default_values'),
  archivedAt: text('archived_at'),
  createdAt: text('created_at').notNull(),
});

export const splitMembers = sqliteTable(
  'split_members',
  {
    groupId: text('group_id')
      .notNull()
      .references(() => splitGroups.id, { onDelete: 'cascade' }),
    personId: text('person_id')
      .notNull()
      .references(() => splitPeople.id),
    position: integer('position').notNull(),
  },
  (table) => [primaryKey({ columns: [table.groupId, table.personId] })],
);

export const splitExpenses = sqliteTable(
  'split_expenses',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id')
      .notNull()
      .references(() => splitGroups.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    /** In `currency`, minor units. */
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency').notNull(),
    /** Group currency per one unit of `currency`; 1 when they are the same. */
    rate: real('rate').notNull().default(1),
    /** Local ISO date (`YYYY-MM-DD`). */
    date: text('date').notNull(),
    category: text('category').notNull(),
    method: text('method', { enum: splitMethods }).notNull(),
    note: text('note').notNull().default(''),
    /** Recurring expenses: the template has `repeat`, its copies point back with `repeatOf`. */
    repeat: text('repeat', { enum: repeats }),
    repeatOf: text('repeat_of'),
    /** On a template: copies were made up to and including this day; only later ones are created. */
    repeatThrough: text('repeat_through'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('split_expenses_group_date').on(table.groupId, table.date),
    uniqueIndex('split_expenses_repeat_day').on(table.repeatOf, table.date),
  ],
);

/** Who paid how much of an expense (in its currency); the rows add up to its amount. */
export const splitPayers = sqliteTable(
  'split_payers',
  {
    expenseId: text('expense_id')
      .notNull()
      .references(() => splitExpenses.id, { onDelete: 'cascade' }),
    personId: text('person_id')
      .notNull()
      .references(() => splitPeople.id),
    amountMinor: integer('amount_minor').notNull(),
  },
  (table) => [primaryKey({ columns: [table.expenseId, table.personId] })],
);

/** Each person's input for the expense's method (see `splitMethods`). */
export const splitShares = sqliteTable(
  'split_shares',
  {
    expenseId: text('expense_id')
      .notNull()
      .references(() => splitExpenses.id, { onDelete: 'cascade' }),
    personId: text('person_id')
      .notNull()
      .references(() => splitPeople.id),
    value: real('value').notNull(),
  },
  (table) => [primaryKey({ columns: [table.expenseId, table.personId] })],
);

/** Lines of an itemized expense; what the lines leave of the total (tax, tip) is shared pro rata. */
export const splitItems = sqliteTable(
  'split_items',
  {
    id: text('id').primaryKey(),
    expenseId: text('expense_id')
      .notNull()
      .references(() => splitExpenses.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    position: integer('position').notNull(),
  },
  (table) => [index('split_items_expense').on(table.expenseId)],
);

export const splitItemPeople = sqliteTable(
  'split_item_people',
  {
    itemId: text('item_id')
      .notNull()
      .references(() => splitItems.id, { onDelete: 'cascade' }),
    personId: text('person_id')
      .notNull()
      .references(() => splitPeople.id),
  },
  (table) => [primaryKey({ columns: [table.itemId, table.personId] })],
);

/** A settle-up: `fromId` paid `toId` back, in the group's currency. */
export const splitPayments = sqliteTable(
  'split_payments',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id')
      .notNull()
      .references(() => splitGroups.id, { onDelete: 'cascade' }),
    fromId: text('from_id')
      .notNull()
      .references(() => splitPeople.id),
    toId: text('to_id')
      .notNull()
      .references(() => splitPeople.id),
    amountMinor: integer('amount_minor').notNull(),
    date: text('date').notNull(),
    note: text('note').notNull().default(''),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('split_payments_group_date').on(table.groupId, table.date)],
);
