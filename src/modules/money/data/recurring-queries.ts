import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { eq, sql } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { baseCurrency, toRsdMinor } from '@/utils/amount';
import { toIsoDate } from '@/utils/format-date';

import { moneyKeys } from './queries';
import { storeNbsRate } from './rate-queries';
import {
  moneyEntries,
  moneyRecurring,
  moneyRates,
  type CategoryKind,
  type Frequency,
  type Space,
} from './schema';
import { addDays, isIsoDate } from '../domain/dates';
import { newId } from '../domain/ids';
import { oldestRateDate, pickRate } from '../domain/rates';
import { initialCursor, missingOccurrences, usesWeekday } from '../domain/recurring';

export type Rule = typeof moneyRecurring.$inferSelect;

export const recurringQuery = () =>
  queryOptions({
    queryKey: moneyKeys.recurring(),
    queryFn: async (): Promise<Rule[]> => getDb().select().from(moneyRecurring).all(),
  });

export function useRecurring() {
  return useQuery(recurringQuery());
}

export type RuleDraft = {
  id?: string;
  space: Space;
  /** The business of a `business` rule. */
  businessId: string | null;
  kind: CategoryKind;
  amountMinor: number;
  currency: string;
  categoryId: string;
  note: string;
  frequency: Frequency;
  day: number;
  startDate: string;
  /** For a new rule whose start is in the past: create nothing for the days before today. */
  skipPast?: boolean;
};

export function useSaveRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, skipPast = false, ...rule }: RuleDraft) => {
      if (rule.amountMinor <= 0) throw new Error('A rule needs an amount.');
      const weekday = usesWeekday(rule.frequency);
      const lastDay = weekday ? 7 : 31;
      if (!Number.isInteger(rule.day) || rule.day < 1 || rule.day > lastDay)
        throw new Error(weekday ? 'Pick a weekday.' : 'Pick a day from 1 to 31.');
      if (!isIsoDate(rule.startDate)) throw new Error('Pick a start date.');
      const db = getDb();
      const today = toIsoDate(new Date());
      const note = rule.note.trim();
      if (!id) {
        const generatedThrough = initialCursor(rule.startDate, today, skipPast);
        db.insert(moneyRecurring)
          .values({ id: newId(), ...rule, note, generatedThrough })
          .run();
        return;
      }
      // Editing changes only what comes next: the cursor stays, so a new day or frequency creates
      // nothing for days that were handled already.
      const saved = db.select().from(moneyRecurring).where(eq(moneyRecurring.id, id)).get();
      const generatedThrough = saved?.generatedThrough ?? addDays(today, -1);
      db.update(moneyRecurring)
        .set({ ...rule, note, generatedThrough })
        .where(eq(moneyRecurring.id, id))
        .run();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: moneyKeys.recurring() }),
  });
}

/** Stops a rule from `endDate` on, or lets it run again (`null`) from today: the pause stays empty. */
export function useStopRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, endDate }: { id: string; endDate: string | null }) => {
      const db = getDb();
      const rule = db.select().from(moneyRecurring).where(eq(moneyRecurring.id, id)).get();
      if (!rule) return;
      const yesterday = addDays(toIsoDate(new Date()), -1);
      const handled = rule.generatedThrough ?? '';
      const generatedThrough =
        endDate === null && handled < yesterday ? yesterday : rule.generatedThrough;
      db.update(moneyRecurring)
        .set({ endDate, generatedThrough })
        .where(eq(moneyRecurring.id, id))
        .run();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: moneyKeys.recurring() }),
  });
}

/** Removes a rule. What it created stays, as entries like any other. */
export function useDeleteRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      getDb().transaction((tx) => {
        tx.update(moneyEntries)
          .set({ recurringId: null, occurrenceDate: null })
          .where(eq(moneyEntries.recurringId, id))
          .run();
        tx.delete(moneyRecurring).where(eq(moneyRecurring.id, id)).run();
      });
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: moneyKeys.recurring() }),
        queryClient.invalidateQueries({ queryKey: moneyKeys.entries() }),
      ]),
  });
}

export type Generated = {
  /** Entries added. */
  created: number;
  /** Whether any rule moved on, with or without an entry. */
  moved: boolean;
  /** The days that wait for a rate. */
  waiting: { currency: string; date: string }[];
};

/**
 * Creates the entries every rule owes up to `today` and moves each rule's cursor there. Days up to
 * the cursor are never looked at again, so an entry the user deleted or moved does not come back.
 * A foreign-currency rule stops at the first day without a recent rate and goes on once there is
 * one, rather than using a rate of any age.
 */
export function generateRecurring(today: string): Generated {
  const result: Generated = { created: 0, moved: false, waiting: [] };
  getDb().transaction((tx) => {
    const rates = tx.select().from(moneyRates).all();
    // Entries from before their rule's day was stored: it is the date they had. IGNORE keeps a row
    // as it is if the rule already has an entry for that day.
    tx.run(sql`
      UPDATE OR IGNORE money_entries SET occurrence_date = date
      WHERE recurring_id IS NOT NULL AND occurrence_date IS NULL
    `);
    for (const rule of tx.select().from(moneyRecurring).all()) {
      // A rule from before cursors: everything until today counts as handled, because entries
      // deleted or moved in the past cannot be told from ones never made.
      const from = rule.generatedThrough ?? addDays(today, -1);
      let through = from < today ? today : from;
      const due = missingOccurrences({ ...rule, generatedThrough: from }, new Set(), today);
      for (const date of due) {
        const picked = pickRate(rates, rule.currency, date, oldestRateDate(date));
        if (!picked) {
          through = addDays(date, -1);
          for (const day of due) {
            if (day >= date) result.waiting.push({ currency: rule.currency, date: day });
          }
          break;
        }
        const inserted = tx
          .insert(moneyEntries)
          .values({
            id: newId(),
            space: rule.space,
            businessId: rule.businessId,
            kind: rule.kind,
            amountMinor: rule.amountMinor,
            currency: rule.currency,
            rate: picked.rate,
            amountRsdMinor: toRsdMinor(rule.amountMinor, picked.rate),
            categoryId: rule.categoryId,
            date,
            note: rule.note,
            recurringId: rule.id,
            occurrenceDate: date,
            createdAt: new Date().toISOString(),
          })
          .onConflictDoNothing()
          .run();
        result.created += inserted.changes;
      }
      if (through !== rule.generatedThrough) {
        tx.update(moneyRecurring)
          .set({ generatedThrough: through })
          .where(eq(moneyRecurring.id, rule.id))
          .run();
        result.moved = true;
      }
    }
  });
  return result;
}

function useAfterGenerating() {
  const queryClient = useQueryClient();
  return ({ created, moved }: Pick<Generated, 'created' | 'moved'>) => {
    // Most opens create nothing; then nothing is read again.
    if (created > 0) void queryClient.invalidateQueries({ queryKey: moneyKeys.entries() });
    if (moved) void queryClient.invalidateQueries({ queryKey: moneyKeys.recurring() });
  };
}

/** Creates what the rules owe with the rates already known; resolves with how many entries. */
export function useGenerateRecurring() {
  const refresh = useAfterGenerating();
  return useMutation({
    mutationFn: async (today: string) => {
      const generated = generateRecurring(today);
      refresh(generated);
      return generated.created;
    },
  });
}

/** Rates asked for in one go; a rule that waited longer goes on at the next run. */
const maxFetches = 12;

/**
 * Creates what the rules owe, getting the NBS rates foreign ones wait for. Offline they keep
 * waiting; the Recurring screen says so.
 */
export function useCatchUpRecurring() {
  const queryClient = useQueryClient();
  const refresh = useAfterGenerating();
  return useMutation({
    mutationFn: async (today: string): Promise<Generated> => {
      const first = generateRecurring(today);
      if (first.waiting.length === 0) {
        refresh(first);
        return first;
      }
      const wanted = [
        ...new Map(first.waiting.map((day) => [`${day.currency} ${day.date}`, day])).values(),
      ].slice(0, maxFetches);
      let stored = 0;
      for (const { currency, date } of wanted) {
        if (await storeNbsRate(currency, date, today)) stored += 1;
        else break;
      }
      const second = stored > 0 ? generateRecurring(today) : null;
      const result: Generated = {
        created: first.created + (second?.created ?? 0),
        moved: first.moved || (second?.moved ?? false),
        waiting: (second ?? first).waiting,
      };
      if (stored > 0) void queryClient.invalidateQueries({ queryKey: moneyKeys.rates() });
      refresh(result);
      return result;
    },
  });
}

/** Whether a foreign rule has a day due that waits for a rate. */
export const isWaitingForRate = (rule: Rule, today: string): boolean =>
  rule.currency !== baseCurrency &&
  rule.generatedThrough !== null &&
  missingOccurrences(rule, new Set(), today).length > 0;
