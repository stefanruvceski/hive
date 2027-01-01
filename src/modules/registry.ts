import type { Href } from 'expo-router';

import type { QuickAction } from '@/components/app-button';
import type { IconName } from '@/components/ui/icon';
import type { AppTint } from '@/constants/theme';
import type { SearchRow } from '@/utils/app-search';
import type { HomeSummaryResult } from '@/utils/home-summary';
import type { TypedAction } from '@/utils/typed-action';
import type { WeekReporter } from '@/utils/week-report';

import { useBooksHomeSummary } from './books/data/home-summary';
import { booksSearchRows } from './books/data/search-rows';
import { useFeederHomeSummary } from './feeder/data/home-summary';
import { feederSearchRows } from './feeder/data/search-rows';
import { useFeederTypedActions } from './feeder/data/typed-actions';
import { feederWeekReport } from './feeder/data/week-report';
import { useHabitsHomeSummary } from './habits/data/home-summary';
import { habitsSearchRows } from './habits/data/search-rows';
import { useHabitsTypedActions } from './habits/data/typed-actions';
import { habitsWeekReport } from './habits/data/week-report';
import { useHealthHomeSummary } from './health/data/home-summary';
import { healthSearchRows } from './health/data/search-rows';
import { useHealthTypedActions } from './health/data/typed-actions';
import { healthWeekReport } from './health/data/week-report';
import { type DefaultHomeGroupId } from './home-groups';
import { useMoneyHomeSummary } from './money/data/home-summary';
import { moneySearchRows } from './money/data/search-rows';
import { useMoneyTypedActions } from './money/data/typed-actions';
import { moneyWeekReport } from './money/data/week-report';
import { useSplitHomeSummary } from './split/data/home-summary';
import { splitSearchRows } from './split/data/search-rows';
import { useWalletHomeSummary } from './wallet/data/home-summary';
import { walletSearchRows } from './wallet/data/search-rows';

export { type DefaultHomeGroupId, defaultHomeGroups } from './home-groups';

/** A mini-app inside Hive (Health, Habits, Money…). Scaffold one with `pnpm new:module <id>`. */
export type HiveModule = {
  /** kebab-case; also the route segment (`/<id>`) and the prefix of the module's tables. */
  id: string;
  title: string;
  /** One line describing the app, shown where it is listed by name. */
  description: string;
  /** Per-platform name — a bare SF Symbol string renders nothing on Android (agent-rules/03 §6). */
  icon: IconName;
  /** The app's color on its tile (`AppTints`); never the accent teal. */
  tint: AppTint;
  /** The Home group a new install puts it in. */
  group: DefaultHomeGroupId;
  href: Href;
  /**
   * Optional: the module's widget in Home's Today section (#33). A hook, called once per render by
   * that module's widget; keep it light (its own queries + pure counting in `domain/`).
   */
  useHomeSummary?: () => HomeSummaryResult;
  /** Shortcuts shown by a long press on the app's tile; the hrefs are the module's own routes. */
  quickActions?: readonly QuickAction[];
  /** Everything the search across apps (`/search`) finds in this one, read from the database. */
  searchRows?: () => SearchRow[];
  /**
   * What the words typed into Search can do here ("coffee 350" → an expense). A hook, called on
   * every key press: return nothing quickly when the words mean nothing to the app.
   */
  useTypedActions?: (text: string) => readonly TypedAction[];
  /** The app's part of Your week (`/week`), read from the database. */
  weekReport?: WeekReporter;
  /** Holds private numbers or documents: Settings offers a lock for it (biometrics or passcode). */
  lockable?: boolean;
};

/**
 * Every module, in default order within its group. Where the user moved, pinned or hid an app is
 * stored in `home_apps`.
 */
export const hiveModules: readonly HiveModule[] = [
  {
    id: 'health',
    title: 'Health',
    description: 'Training, recovery, sleep and weight.',
    icon: { ios: 'heart', android: 'favorite', web: 'favorite' },
    tint: 'health',
    group: 'body-mind',
    href: '/health',
    useHomeSummary: useHealthHomeSummary,
    searchRows: healthSearchRows,
    useTypedActions: useHealthTypedActions,
    weekReport: healthWeekReport,
    quickActions: [
      {
        id: 'health-start',
        label: 'Start workout',
        icon: { ios: 'dumbbell', android: 'fitness_center', web: 'fitness_center' },
        href: '/health/start',
      },
      {
        id: 'health-library',
        label: 'Exercises',
        icon: { ios: 'list.bullet', android: 'list', web: 'list' },
        href: { pathname: '/health', params: { tab: 'train' } },
      },
    ],
  },
  {
    id: 'habits',
    title: 'Habits',
    description: 'What you want to do every day.',
    icon: { ios: 'checkmark.circle', android: 'task_alt', web: 'task_alt' },
    tint: 'habits',
    group: 'body-mind',
    href: '/habits',
    useHomeSummary: useHabitsHomeSummary,
    searchRows: habitsSearchRows,
    useTypedActions: useHabitsTypedActions,
    weekReport: habitsWeekReport,
    quickActions: [
      {
        id: 'habits-new',
        label: 'New habit',
        icon: { ios: 'plus', android: 'add', web: 'add' },
        href: '/habits/new',
      },
    ],
  },
  {
    id: 'money',
    title: 'Money',
    description: 'Income, spending and budgets for you and your business.',
    icon: { ios: 'dollarsign.circle', android: 'paid', web: 'paid' },
    tint: 'money',
    group: 'money',
    href: '/money',
    useHomeSummary: useMoneyHomeSummary,
    searchRows: moneySearchRows,
    useTypedActions: useMoneyTypedActions,
    weekReport: moneyWeekReport,
    quickActions: [
      {
        id: 'money-entry',
        label: 'New entry',
        icon: { ios: 'plus', android: 'add', web: 'add' },
        href: '/money/entry',
      },
    ],
    lockable: true,
  },
  {
    id: 'wallet',
    title: 'Wallet',
    description: 'Loyalty cards and receipts, always in your pocket.',
    icon: { ios: 'creditcard', android: 'credit_card', web: 'credit_card' },
    tint: 'wallet',
    group: 'money',
    href: '/wallet',
    useHomeSummary: useWalletHomeSummary,
    searchRows: walletSearchRows,
    quickActions: [
      {
        id: 'wallet-scan',
        label: 'Scan receipt',
        icon: { ios: 'qrcode.viewfinder', android: 'qr_code_scanner', web: 'qr_code_scanner' },
        href: { pathname: '/wallet', params: { tab: 'receipts', scan: '1' } },
      },
      {
        // `top`: the pinned card, else the one used last (the card screen resolves it).
        id: 'wallet-show-card',
        label: 'Show card',
        icon: { ios: 'barcode', android: 'barcode', web: 'barcode' },
        href: { pathname: '/wallet/card/[id]', params: { id: 'top' } },
      },
      {
        id: 'wallet-card',
        label: 'New card',
        icon: { ios: 'creditcard', android: 'add_card', web: 'add_card' },
        href: '/wallet/card-new',
      },
    ],
    lockable: true,
  },
  {
    id: 'split',
    title: 'Split',
    description: 'Shared costs with a partner or a group, and who pays whom.',
    icon: { ios: 'person.2.circle', android: 'group', web: 'group' },
    tint: 'split',
    group: 'money',
    href: '/split',
    useHomeSummary: useSplitHomeSummary,
    searchRows: splitSearchRows,
    quickActions: [
      {
        // Starts in the group used last (the expense screen picks it).
        id: 'split-expense',
        label: 'New expense',
        icon: { ios: 'plus', android: 'add', web: 'add' },
        href: '/split/expense',
      },
    ],
  },
  {
    id: 'feeder',
    title: 'Feeder',
    description: 'Your Tuya pet feeder: feed the cat and change its meals.',
    icon: { ios: 'pawprint', android: 'pets', web: 'pets' },
    tint: 'feeder',
    group: 'household',
    href: '/feeder',
    useHomeSummary: useFeederHomeSummary,
    searchRows: feederSearchRows,
    useTypedActions: useFeederTypedActions,
    weekReport: feederWeekReport,
    // They open a screen; neither feeds by itself.
    quickActions: [
      {
        id: 'feeder-feed',
        label: 'Feed now',
        icon: { ios: 'pawprint', android: 'pets', web: 'pets' },
        href: { pathname: '/feeder', params: { feed: '1' } },
      },
      {
        id: 'feeder-schedule',
        label: 'Schedule',
        icon: { ios: 'clock', android: 'schedule', web: 'schedule' },
        href: '/feeder/schedule',
      },
    ],
  },
  {
    id: 'prints',
    title: 'Prints',
    description: 'Photos on paper, straight to your SELPHY printer.',
    icon: { ios: 'printer', android: 'print', web: 'print' },
    tint: 'prints',
    group: 'creative',
    href: '/prints',
  },
  {
    id: 'books',
    title: 'Picco',
    description: 'Books, games and everything else for your e-reader.',
    // A small device with lines of text on it, not a book: it is the home of all the reader does.
    icon: { ios: 'ipad', android: 'aod', web: 'aod' },
    tint: 'books',
    group: 'creative',
    href: '/books',
    useHomeSummary: useBooksHomeSummary,
    searchRows: booksSearchRows,
    quickActions: [
      {
        id: 'books-store',
        label: 'Picco Bookstore',
        icon: { ios: 'books.vertical', android: 'local_library', web: 'local_library' },
        href: '/books/store',
      },
      {
        id: 'books-todos',
        label: 'To-dos on the Picco',
        icon: { ios: 'checklist', android: 'checklist', web: 'checklist' },
        href: '/books/todos',
      },
    ],
  },
];
