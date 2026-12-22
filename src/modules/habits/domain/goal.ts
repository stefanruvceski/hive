// Measurable habits: a daily target in a unit (glasses, minutes, kg). Pure; tested in goal.test.ts.

import { formatNumber, numberToField } from '@/utils/amount';

import type { Completion } from './streak';
import type { Aggregation } from '../data/schema';

export type { Aggregation };

/** A measurable habit's goal: what it counts, the daily target and how amounts roll up. */
export type Goal = { unit: string; target: number; aggregation: Aggregation };

export const aggregations: readonly { value: Aggregation; label: string }[] = [
  { value: 'sum', label: 'Sum' },
  { value: 'avg', label: 'Average' },
  { value: 'max', label: 'Best day' },
  { value: 'last', label: 'Latest' },
];

/**
 * A habit with a positive daily target is measured by an amount, and so is a quit habit with a
 * unit and a limit of 0 ("0 cigarettes"); others are done or not.
 */
export function isMeasurable(habit: {
  target?: number | null;
  quit?: boolean | null;
  unit?: string | null;
}): boolean {
  if (habit.target == null) return false;
  return habit.target > 0 || (habit.target === 0 && !!habit.quit && !!habit.unit);
}

/** A goal is met when a plain habit reaches the target, or a quit habit stays at or under its limit. */
export function isAmountDone(
  habit: { target?: number | null; quit?: boolean | null },
  amount: number,
): boolean {
  const target = habit.target ?? 0;
  return habit.quit ? amount <= target : amount >= target;
}

type GoalHabit = {
  target?: number | null;
  quit?: boolean | null;
  unit?: string | null;
};

/**
 * Whether a logged day counts as done. The outcome stored when it was logged wins, so changing the
 * goal later never rewrites the past; a row from before outcomes were stored is judged by the goal
 * of today (a day without an amount is a plain "done").
 */
export function isCompletionDone(habit: GoalHabit, completion: Completion): boolean {
  if (completion.skipped) return false;
  if (completion.done != null) return completion.done;
  if (!isMeasurable(habit) || completion.amount == null) return true;
  return isAmountDone(habit, completion.amount);
}

/** The completions that make a day done, of the given habits. */
export function countingCompletions(
  habits: readonly ({ id: string } & GoalHabit)[],
  completions: readonly Completion[],
): Completion[] {
  const byId = new Map(habits.map((habit) => [habit.id, habit]));
  return completions.filter((completion) => {
    const habit = byId.get(completion.habitId);
    return habit !== undefined && isCompletionDone(habit, completion);
  });
}

/** Each habit's done dates, with the target honoured; the set every screen reads. */
export function doneDatesFor(
  habits: readonly ({ id: string } & GoalHabit)[],
  completions: readonly Completion[],
): Map<string, Set<string>> {
  const byHabit = new Map<string, Set<string>>();
  for (const { habitId, date } of countingCompletions(habits, completions)) {
    const dates = byHabit.get(habitId) ?? new Set<string>();
    dates.add(date);
    byHabit.set(habitId, dates);
  }
  return byHabit;
}

/** Each habit's skipped days: they neither count nor break a streak. */
export function skippedDatesFor(completions: readonly Completion[]): Map<string, Set<string>> {
  const byHabit = new Map<string, Set<string>>();
  for (const { habitId, date, skipped } of completions) {
    if (!skipped) continue;
    const dates = byHabit.get(habitId) ?? new Set<string>();
    dates.add(date);
    byHabit.set(habitId, dates);
  }
  return byHabit;
}

/** Rolls amounts (in date order) up over a period; 0 without any. */
export function periodAmount(aggregation: Aggregation, amounts: readonly number[]): number {
  if (amounts.length === 0) return 0;
  switch (aggregation) {
    case 'sum':
      return amounts.reduce((total, amount) => total + amount, 0);
    case 'avg':
      return amounts.reduce((total, amount) => total + amount, 0) / amounts.length;
    case 'max':
      return Math.max(...amounts);
    case 'last':
      return amounts[amounts.length - 1] ?? 0;
  }
}

// Numbers from here up get a thousands separator; "1000" reads fine without one.
const groupedFrom = 10_000;

/** "2,5 L", "3 glasses", "12.000 steps": up to two decimals in the app's number format, then the unit. */
export function formatAmount(amount: number, unit?: string | null): string {
  const text =
    Math.abs(amount) >= groupedFrom
      ? formatNumber(amount)
      : numberToField(Number(amount.toFixed(2)));
  return unit ? `${text} ${unit}` : text;
}

/** How far an amount is to its target, 0–1. */
export function amountProgress(amount: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(1, Math.max(0, amount / target));
}

export type AmountChange = { habitId: string; date: string; amount: number | null };

/** The completions after logging an amount on a day (null clears it): the optimistic cache update. */
export function setAmount(
  completions: readonly Completion[],
  { habitId, date, amount }: AmountChange,
): Completion[] {
  const others = completions.filter((row) => row.habitId !== habitId || row.date !== date);
  return amount === null ? others : [...others, { habitId, date, amount }];
}

/** A goal needs a target above zero; a habit to quit may also have a limit of 0 of some unit. */
export function isValidGoal(goal: Goal, quit = false): boolean {
  return goalProblem(goal, quit) === null;
}

/** Why a goal cannot be saved yet, for the person filling it in; null when it can. */
export function goalProblem(goal: Goal, quit = false): string | null {
  if (goal.target > 0 && Number.isFinite(goal.target)) return null;
  if (!quit) return 'Enter a daily target above 0.';
  if (goal.target !== 0) return 'Enter a daily limit, 0 or more.';
  return goal.unit.trim() ? null : 'Enter a unit too, e.g. cigarettes, to set a limit of 0.';
}

// Steps people count in; the one nearest to an eighth of the target is used.
const niceSteps = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000];

/** How much a tap (and the − and + buttons) changes an amount: about an eighth of the target. */
export function amountStep(target: number): number {
  if (target < 1) return target > 0 ? 0.1 : 1;
  if (target < 5) return 0.5;
  const wanted = target / 8;
  const distance = (step: number) => Math.abs(Math.log(step / wanted));
  return niceSteps.reduce((best, step) => (distance(step) < distance(best) ? step : best), 1);
}

const twoDecimals = (value: number) => Number(value.toFixed(2));

/** The amount after one tap on the circle: a step more. */
export function nextAmount(habit: GoalHabit, amount: number | undefined): number {
  return twoDecimals((amount ?? 0) + amountStep(habit.target ?? 0));
}

/**
 * The quick buttons of the amount sheet: a few steps more, and what is left to the target. A habit
 * to quit has no "fill it up".
 */
export function quickAmounts(
  target: number,
  amount: number,
  quit = false,
): { label: string; amount: number }[] {
  const step = amountStep(target);
  const left = twoDecimals(target - amount);
  const more = [step * 2, step * 5]
    .map(twoDecimals)
    .filter((by) => quit || by < left || left <= 0)
    .map((by) => ({ label: `+${formatAmount(by)}`, amount: twoDecimals(amount + by) }));
  return quit || left <= 0
    ? more
    : [...more, { label: `All ${formatAmount(target)}`, amount: target }];
}

/** "3 of 8 glasses", "2 cigarettes · limit 5": today's amount against the goal. */
export function amountOfTarget(
  amount: number | undefined,
  habit: GoalHabit & { target?: number | null },
): string {
  const target = habit.target ?? 0;
  if (!habit.quit) return `${formatAmount(amount ?? 0)} of ${formatAmount(target, habit.unit)}`;
  const limit = `limit ${formatAmount(target, amount === undefined ? habit.unit : null)}`;
  return amount === undefined
    ? `Not logged · ${limit}`
    : `${formatAmount(amount, habit.unit)} · ${limit}`;
}

/** A compact amount for a small cell, in the app's number format: "5", "2,5", "1,3k", "12k", "1,5M". */
export function shortAmount(amount: number): string {
  if (amount >= 1_000_000) return `${numberToField(Math.round(amount / 100_000) / 10)}M`;
  if (amount >= 1000) {
    const thousands = amount / 1000;
    return thousands < 10
      ? `${numberToField(Math.round(thousands * 10) / 10)}k`
      : `${Math.round(thousands)}k`;
  }
  return numberToField(twoDecimals(amount));
}

/**
 * How far each logged day got to the target, 0–1, by date: a day without an amount counts as done
 * (kept from before the habit was measurable).
 */
export function amountFractions(
  target: number,
  completions: readonly Completion[],
  quit = false,
): Map<string, number> {
  return new Map(
    completions.flatMap((row): [string, number][] => {
      if (row.skipped) return [];
      // The outcome stored that day wins over the goal of today.
      if (row.amount == null || row.done) return [[row.date, 1]];
      if (quit) return [[row.date, row.done == null && row.amount <= target ? 1 : 0]];
      // A day that missed the goal of its time never looks finished, also if the goal is lower now.
      const most = row.done === false ? 0.95 : 1;
      return [[row.date, Math.min(most, amountProgress(row.amount, target))]];
    }),
  );
}

/** What each habit was given on each day: habit id → date → amount (days without one are left out). */
export function amountsByHabit(
  completions: readonly Completion[],
): Map<string, Map<string, number>> {
  const byHabit = new Map<string, Map<string, number>>();
  for (const { habitId, date, amount } of completions) {
    if (amount == null) continue;
    const days = byHabit.get(habitId) ?? new Map<string, number>();
    days.set(date, amount);
    byHabit.set(habitId, days);
  }
  return byHabit;
}

export type SkipChange = { habitId: string; dates: readonly string[]; skipped: boolean };

/**
 * The completions after skipping days, or taking the skips back. Nothing that was logged is lost:
 * a day already done stays done, and an amount survives a skip and comes back with it.
 */
export function setSkipped(
  completions: readonly Completion[],
  { habitId, dates, skipped }: SkipChange,
  habit: GoalHabit = {},
): Completion[] {
  const wanted = new Set(dates);
  const next: Completion[] = [];
  for (const row of completions) {
    if (row.habitId !== habitId || !wanted.has(row.date)) {
      next.push(row);
      continue;
    }
    wanted.delete(row.date);
    if (row.skipped === skipped || (skipped && isCompletionDone(habit, row))) next.push(row);
    else if (skipped) next.push({ ...row, done: null, skipped: true });
    else if (row.amount != null) next.push({ ...row, skipped: false });
  }
  if (skipped) {
    for (const date of wanted) next.push({ habitId, date, amount: null, done: null, skipped });
  }
  return next;
}
