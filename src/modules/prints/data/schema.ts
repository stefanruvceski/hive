import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// Prints tables. Every table name starts with `prints_` so modules never collide in hive.db.
// After changing this file run `pnpm db:generate` and commit the new migration (07 §8).
// A job keeps what was asked for and how it ended. The picture of the sheet is a file beside the
// database, for 30 days (picture-files.ts, docs/decisions/0013).

/** Stored by value — never rename. */
export const finishes = ['borderless', 'border'] as const;
export type Finish = (typeof finishes)[number];

export const paperIds = ['postcard', 'l', 'card'] as const;
export type PaperId = (typeof paperIds)[number];

/**
 * How a print stands. `unknown`: the photo may have reached the printer but no answer came back, so
 * only the user can say whether it printed; Hive never sends it again by itself.
 */
export const jobStatuses = [
  'sending',
  'printing',
  'completed',
  'canceled',
  'failed',
  'unknown',
] as const;
export type JobStatus = (typeof jobStatuses)[number];

export const printsPrinters = sqliteTable('prints_printers', {
  id: text('id').primaryKey(),
  /** The printer's own id (`printer-uuid`): the same printer after the router gave it a new address. */
  uuid: text('uuid').unique(),
  name: text('name').notNull(),
  /** Its address on the Wi-Fi, e.g. 192.168.1.20. */
  host: text('host').notNull(),
  port: integer('port').notNull(),
  createdAt: text('created_at').notNull(),
  lastUsedAt: text('last_used_at'),
});

export const printsJobs = sqliteTable(
  'prints_jobs',
  {
    id: text('id').primaryKey(),
    /** Null once the printer is removed: the history stays. */
    printerId: text('printer_id').references(() => printsPrinters.id, { onDelete: 'set null' }),
    /** The number the printer gave the job, to follow and cancel it. Null until it answers. */
    printerJobId: integer('printer_job_id'),
    paper: text('paper', { enum: paperIds }).notNull().default('postcard'),
    copies: integer('copies').notNull(),
    /** How many different photos were on the sheet. */
    photos: integer('photos').notNull().default(1),
    finish: text('finish', { enum: finishes }).notNull(),
    /** The sheet lay on its side; its page was turned for the printer. */
    sideways: integer('sideways', { mode: 'boolean' }).notNull().default(false),
    status: text('status', { enum: jobStatuses }).notNull(),
    /** The printer's own reason when it failed, e.g. `media-jam-error`. */
    problem: text('problem'),
    createdAt: text('created_at').notNull(),
    finishedAt: text('finished_at'),
    /** When it was put away from the list; null while it is in it. */
    archivedAt: text('archived_at'),
  },
  (table) => [index('prints_jobs_created_at').on(table.createdAt)],
);
