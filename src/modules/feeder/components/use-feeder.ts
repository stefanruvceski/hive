import { useOverrides } from '../data/plan-queries';
import { useFeederSettings } from '../data/settings-queries';
import type { FeederStatus } from '../data/status';
import { useFeederStatus } from '../data/status-queries';
import { type DayOrder, dayOrderOf } from '../domain/day-order';
import { type RawMeal, readPlan } from '../domain/meal-plan';
import { plainPlan, type Override } from '../domain/overrides';
import type { Settings } from '../domain/settings';

export type Feeder = {
  status: FeederStatus;
  settings: Settings;
  overrides: readonly Override[];
  /** Null when Hive can't read the schedule. */
  plan: RawMeal[] | null;
  /** Without the changes for one day. */
  plain: RawMeal[] | null;
  order: DayOrder | null;
};

/** What is known about the feeder, from the phone's own database. */
export function useFeeder() {
  const queries = [useFeederStatus(), useFeederSettings(), useOverrides()] as const;
  const [status, settings, overrides] = [queries[0].data, queries[1].data, queries[2].data];
  let feeder: Feeder | null = null;
  if (status && settings && overrides) {
    const plan = readPlan(status.plan);
    const order = dayOrderOf(status.productId);
    const plain = plan && plainPlan(plan, overrides, order);
    feeder = { status, settings, overrides, plan, plain, order };
  }
  return { feeder, queries };
}
