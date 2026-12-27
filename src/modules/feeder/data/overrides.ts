// The one-day changes waiting to be put back.
import { asc, eq, inArray } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';

import { feederOverrides } from './schema';
import { type RawMeal, readPlan, writePlan } from '../domain/meal-plan';
import type { Override } from '../domain/overrides';

const one = (stored: string | null): RawMeal | null => readPlan(stored)?.[0] ?? null;
const text = (meal: RawMeal | null) => (meal ? writePlan([meal]) : null);

export const storedOverrides = (): Override[] =>
  getDb()
    .select()
    .from(feederOverrides)
    .orderBy(asc(feederOverrides.date), asc(feederOverrides.time))
    .all()
    .map(({ id, kind, date, time, original, temporary }) => ({
      id,
      kind,
      date,
      time,
      original: one(original),
      temporary: one(temporary),
    }));

export function keepOverrides(overrides: readonly Override[]): void {
  if (overrides.length === 0) return;
  const createdAt = new Date().toISOString();
  getDb()
    .insert(feederOverrides)
    .values(
      overrides.map((override) => ({
        ...override,
        original: text(override.original),
        temporary: text(override.temporary),
        createdAt,
      })),
    )
    .run();
}

export function forgetOverrides(ids: readonly string[]): void {
  if (ids.length === 0) return;
  getDb()
    .delete(feederOverrides)
    .where(
      ids.length === 1
        ? eq(feederOverrides.id, ids[0] ?? '')
        : inArray(feederOverrides.id, [...ids]),
    )
    .run();
}
