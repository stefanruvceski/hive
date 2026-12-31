import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// Books tables. Every table name starts with `books_` so modules never collide in hive.db.
// After changing this file run `pnpm db:generate` and commit the new migration (07 §8).
// Dates are ISO text: a backup holds only text, numbers and booleans.

export const itemKinds = ['book', 'picture'] as const;
export type ItemKind = (typeof itemKinds)[number];

export const readingStates = ['to-read', 'reading', 'finished'] as const;
export type ReadingState = (typeof readingStates)[number];

/** The shelf: one row per file kept in `kept/books`. The files themselves are not in a backup. */
export const booksItems = sqliteTable('books_items', {
  id: text('id').primaryKey(),
  kind: text('kind', { enum: itemKinds }).notNull(),
  title: text('title').notNull(),
  author: text('author').notNull().default(''),
  /** One of `bookFormats` or `pictureFormats` (domain/formats.ts). */
  format: text('format').notNull(),
  /** Names in the app's folder, never paths. */
  file: text('file').notNull(),
  cover: text('cover'),
  size: integer('size').notNull(),
  /** SHA-256 of the file: the same one is never kept twice. */
  digest: text('digest').notNull().unique(),
  state: text('state', { enum: readingStates }).notNull().default('to-read'),
  finishedAt: text('finished_at'),
  addedAt: text('added_at').notNull(),
});

export const sendWays = ['wifi', 'cloud'] as const;
export type SendWay = (typeof sendWays)[number];

/**
 * - `sent`: the reader said it has it.
 * - `unsure`: the connection was lost after the file went out; only the reader can tell.
 * - `waiting`: in BOOX's cloud, the reader has not fetched it yet. `taken`: it has.
 */
export const sendResults = ['sent', 'unsure', 'waiting', 'taken'] as const;
export type SendResult = (typeof sendResults)[number];

export const booksSends = sqliteTable(
  'books_sends',
  {
    id: text('id').primaryKey(),
    itemId: text('item_id')
      .notNull()
      .references(() => booksItems.id, { onDelete: 'cascade' }),
    way: text('way', { enum: sendWays }).notNull(),
    result: text('result', { enum: sendResults }).notNull(),
    /** BOOX's id of a cloud send, to ask whether the reader fetched it. */
    pushId: text('push_id'),
    at: text('at').notNull(),
  },
  (table) => [index('books_sends_item').on(table.itemId, table.at)],
);

/**
 * What both lists on the reader share: a row knows what BOOX has of it. New columns for each table:
 * shared ones would give both the same index name.
 */
const synced = () => ({
  id: text('id').primaryKey(),
  /** BOOX's id; null until it was sent there. */
  serverId: text('server_id').unique(),
  title: text('title').notNull(),
  createdAt: text('created_at').notNull(),
  /** What BOOX had at the last sync (`lineKey`); anything else here means there is something to send. */
  sent: text('sent'),
  /** Deleted here, and BOOX does not know yet. */
  deleted: integer('deleted', { mode: 'boolean' }).notNull().default(false),
});

export const booksTodos = sqliteTable('books_todos', {
  ...synced(),
  done: integer('done', { mode: 'boolean' }).notNull().default(false),
});

export const booksCountdowns = sqliteTable('books_countdowns', {
  ...synced(),
  /** Local ISO date (`YYYY-MM-DD`). */
  date: text('date').notNull(),
});

/** OPDS catalogs the user added. The password, if any, is in the Keystore (`books.catalogs`). */
export const booksCatalogs = sqliteTable('books_catalogs', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  url: text('url').notNull().unique(),
  createdAt: text('created_at').notNull(),
});

/** One row (id 1). */
export const booksPrefs = sqliteTable('books_prefs', {
  id: integer('id').primaryKey(),
  /** Asks BOOX to turn an EPUB sent through the cloud into its own format, as its app does. */
  opub: integer('opub', { mode: 'boolean' }).notNull().default(true),
  /** The BOOX account the lists were last synced with: another one knows none of their ids. */
  account: text('account').notNull().default(''),
  /** Address of the reader that last took something over Wi-Fi, for when the search finds none. */
  reader: text('reader').notNull().default(''),
});
