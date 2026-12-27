// What a module shows on Home's Today section (#33), and which modules show one. Pure: modules,
// screens and hooks all import it.

import type { HomeRows } from './home-groups';

/**
 * A module's summary for today. `label` is what a screen reader says after the app's name
 * ("Habits: 1 of 2 done today").
 */
export type HomeSummary =
  /** A small progress ring with `done`/`total`, and what is still to do today, in order. */
  | { kind: 'progress'; done: number; total: number; label: string; upNext: UpNextItem[] }
  /**
   * A headline and a line under it. `caption` is a small line above the headline saying what it
   * is. `figure` says the headline is a number or a time of day, drawn big; a headline with a
   * `footnote` (its unit, small beside it) is one too. `body` may be empty. `ring` adds a small
   * progress ring with `text` beside it (a share of 0..1 or more).
   */
  | {
      kind: 'message';
      caption?: string;
      headline: string;
      figure?: boolean;
      body: string;
      label: string;
      ring?: { share: number; text: string };
      footnote?: string;
    };

/** One thing still to do today: `icon` is an emoji or a short symbol shown before its name. */
export type UpNextItem = { id: string; icon: string; name: string };

/** What a module's `useHomeSummary` returns while its data loads, fails or is ready. */
export type HomeSummaryResult =
  { status: 'pending' } | { status: 'error' } | { status: 'success'; summary: HomeSummary };

type WithSummary<M extends { useHomeSummary?: unknown }> = M & {
  useHomeSummary: NonNullable<M['useHomeSummary']>;
};

/** Modules with a summary hook that the user hasn't hidden on Home, in registry order. */
export function todayModules<M extends { id: string; useHomeSummary?: unknown }>(
  modules: readonly M[],
  rows: HomeRows,
): WithSummary<M>[] {
  const hidden = new Set(rows.apps.filter((row) => row.hidden).map((row) => row.moduleId));
  return modules.filter(
    (module): module is WithSummary<M> =>
      module.useHomeSummary !== undefined && !hidden.has(module.id),
  );
}

/** A widget lists at most this many things still to do. */
export const UP_NEXT_MAX = 3;

/** What a widget lists: everything if it fits, else one row fewer and how many more there are. */
export function visibleUpNext<T>(items: readonly T[]): { shown: T[]; more: number } {
  if (items.length <= UP_NEXT_MAX) return { shown: [...items], more: 0 };
  const shown = items.slice(0, UP_NEXT_MAX - 1);
  return { shown, more: items.length - shown.length };
}

const NBSP = '\u00A0';
/** A fact longer than this may not fit on a widget's line, so it keeps its ordinary spaces. */
const WHOLE_FACT_MAX = 22;

/**
 * A widget's last line, breaking between its facts and not inside one: "Low recovery, 1 ring
 * closed" wraps after the comma. Facts are what ", " and " · " separate; a line with one fact
 * wraps like any sentence.
 */
export function wholeFacts(body: string): string {
  const parts = body.split(/(, | · )/);
  if (parts.length === 1) return body;
  return parts
    .map((part, index) => {
      if (index % 2 === 1) return part === ', ' ? part : `${NBSP}· `;
      return part.length <= WHOLE_FACT_MAX ? part.replace(/ /g, NBSP) : part;
    })
    .join('');
}
