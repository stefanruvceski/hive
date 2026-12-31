// Every table that goes into the all-apps backup, parents before children (the restore clears them
// in reverse). Like registry.ts this is the shell's list, not a module: it is the one place that
// knows each module's tables. A new module adds its schema here (and a table test keeps this honest).
//
// Core tables: businesses and the Home layout (groups, app places) travel with the data. Not listed,
// on purpose: `settings` (the backup folder is a URI only this phone can open, and the last-backup
// time describes this phone), `home_app_usage` (a rolling 30-day open count) and the event outbox
// (`core_events`, `core_event_cursor`, `core_event_failures`: in-flight work, cleared by the restore
// itself), `core_error_log` (what went wrong on this phone) `health_syncs` (when this phone last
// asked each service), `health_timers` (a workout going on right now), `feeder_status` (what the
// feeder said last) and `feeder_overrides` (one-day changes the feeder has right now: an old copy
// could change its schedule wrongly). The files of Books and the pictures of Prints are not in a
// backup either: only what is known about them.
import { coreBusinesses, homeApps, homeGroups } from '@/lib/db/schema';

import {
  booksCatalogs,
  booksCountdowns,
  booksItems,
  booksPrefs,
  booksSends,
  booksTodos,
} from './books/data/schema';
import { feederLog, feederPrefs, feederPresets } from './feeder/data/schema';
import {
  habitsCompletions,
  habitsHabits,
  habitsMood,
  habitsReminders,
  habitsTodos,
} from './habits/data/schema';
import {
  healthActivities,
  healthCoachNotes,
  healthCustomExercises,
  healthIntensity,
  healthMarks,
  healthNights,
  healthPlanDays,
  healthPrefs,
  healthSessionExercises,
  healthSessions,
  healthSets,
  healthWeights,
  healthWellness,
  healthWorkoutExercises,
} from './health/data/schema';
import {
  moneyBudgets,
  moneyCategories,
  moneyEntries,
  moneyItems,
  moneyPrefs,
  moneyRates,
  moneyRecurring,
  moneyShopCategories,
} from './money/data/schema';
import { printsJobs, printsPrinters } from './prints/data/schema';
import {
  splitExpenses,
  splitGroups,
  splitItemPeople,
  splitItems,
  splitMembers,
  splitPayers,
  splitPayments,
  splitPeople,
  splitShares,
} from './split/data/schema';
import {
  walletCards,
  walletNotSame,
  walletProductAliases,
  walletReceiptItems,
  walletReceipts,
  walletShopAliases,
} from './wallet/data/schema';

export const backupTables = [
  coreBusinesses,
  homeGroups,
  homeApps,
  habitsHabits,
  habitsCompletions,
  habitsMood,
  habitsTodos,
  habitsReminders,
  healthPrefs,
  healthPlanDays,
  healthWorkoutExercises,
  healthMarks,
  healthActivities,
  healthSessions,
  healthSessionExercises,
  healthSets,
  healthCustomExercises,
  healthWeights,
  healthWellness,
  healthNights,
  healthIntensity,
  healthCoachNotes,
  moneyPrefs,
  moneyCategories,
  moneyRecurring,
  moneyEntries,
  moneyItems,
  moneyRates,
  moneyBudgets,
  moneyShopCategories,
  splitPeople,
  splitGroups,
  splitMembers,
  splitExpenses,
  splitPayers,
  splitShares,
  splitItems,
  splitItemPeople,
  splitPayments,
  walletCards,
  walletReceipts,
  walletReceiptItems,
  walletProductAliases,
  walletShopAliases,
  walletNotSame,
  feederPrefs,
  feederPresets,
  feederLog,
  printsPrinters,
  printsJobs,
  booksPrefs,
  booksItems,
  booksSends,
  booksTodos,
  booksCountdowns,
  booksCatalogs,
] as const;

/**
 * The tables of the very first backups (#90): every real file has them, so one without is cut down
 * and is refused. Tables added later may be missing from an older file; they come back empty.
 */
export const tablesInEveryBackup = [
  'core_businesses',
  'habits_habits',
  'habits_completions',
  'habits_mood',
  'habits_todos',
  'habits_reminders',
  'money_prefs',
  'money_categories',
  'money_recurring',
  'money_entries',
  'money_items',
  'money_rates',
  'money_budgets',
  'wallet_cards',
  'wallet_receipts',
  'wallet_receipt_items',
  'wallet_product_aliases',
  'wallet_shop_aliases',
  'wallet_not_same',
] as const;
