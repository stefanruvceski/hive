import migrations from './migrations/migrations';

/** The schema this app's database has: how many migrations made it. */
export const schemaVersion = (): number => migrations.journal.entries.length;
