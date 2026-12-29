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

/**
 * Why Hive lost track of a print. On one that is still going: Hive looks for it at the printer.
 * - `no-answer`: the connection was lost while the photo went out.
 * - `closed`: Hive was closed then.
 * - `no-number`: the printer took it without giving it a number.
 * - `forgotten`: the printer no longer knows it, or gives its number to another job.
 * - `no-end`: the printer is ready again but never said that it ended.
 * - `gave-up`: the printer was out of reach for too long.
 */
export const doubts = [
  'no-answer',
  'closed',
  'no-number',
  'forgotten',
  'no-end',
  'gave-up',
] as const;
export type Doubt = (typeof doubts)[number];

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
    /** Why it failed: what the printer said (`PrinterProblem`), or what the user chose (`FailReason`). */
    problem: text('problem'),
    /** Why Hive did not know how it ended; null when it did. */
    doubt: text('doubt', { enum: doubts }),
    createdAt: text('created_at').notNull(),
    finishedAt: text('finished_at'),
    /** When the user said how it ended. From then on Hive leaves it alone (docs/decisions/0014). */
    settledAt: text('settled_at'),
    /** What Hive had made of it before the user said so. */
    hiveSaid: text('hive_said', { enum: jobStatuses }),
    /** When it was put away from the list; null while it is in it. */
    archivedAt: text('archived_at'),
  },
  (table) => [index('prints_jobs_created_at').on(table.createdAt)],
);
