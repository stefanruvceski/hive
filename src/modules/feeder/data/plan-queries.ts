// The one path by which Hive changes the schedule. The feeder takes only a whole list, so this
// reads it fresh, stops when it is not what the user was looking at, sends the new list once, and
// says "saved" only after the feeder has shown it.
import {
  mutationOptions,
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { ServiceError } from '@/lib/service-error';

import { readBeforeSending } from './feed-queries';
import { feederKeys, planScope, refreshLocal } from './keys';
import { addLog, lastPlanChange, setLogResult } from './log';
import { forgetOverrides, keepOverrides, storedOverrides } from './overrides';
import { storedSettings, writeSettings } from './settings-queries';
import { readFeeder } from './status';
import { sendCommand, TuyaError } from './tuya-client';
import { wait } from './wait';
import { dayOrderOf } from '../domain/day-order';
import { type RawMeal, readPlan, samePlan, writePlan } from '../domain/meal-plan';
import { endOf, type Override, putBack } from '../domain/overrides';
import { planProblem } from '../domain/plan-checks';
import type { Settings } from '../domain/settings';

export type PlanChange = {
  /** The schedule the user looked at. */
  shown: string;
  next: readonly RawMeal[];
  /** What it is, for the history: "Added 07:30". */
  note: string;
  /** One-day changes that begin with it, and the ones it ends. */
  starts?: readonly Override[];
  ends?: readonly string[];
  /** Set by Pause, and null by Resume. */
  paused?: Settings['paused'];
};

/**
 * - `saved`: the feeder shows it.
 * - `unconfirmed`: it was sent, and the feeder does not show it yet.
 * - `changed-elsewhere`: the schedule is no longer the one the user looked at. Nothing was sent.
 */
export type PlanResult = { state: 'saved' | 'unconfirmed' | 'changed-elsewhere' };

const LOOK_EVERY_MS = 1500;
const LOOKS = 10;

/** Whether the feeder comes to show a schedule, within about 15 seconds. */
async function shows(plan: readonly RawMeal[]): Promise<boolean> {
  for (let look = 0; look < LOOKS; look += 1) {
    if (look > 0) await wait(LOOK_EVERY_MS);
    try {
      if (samePlan(readPlan((await readFeeder()).plan), plan)) return true;
    } catch (error) {
      // Not an answer about the schedule: the next look may bring one.
      if (!(error instanceof TuyaError) || error.signIn) return false;
    }
  }
  return false;
}

/**
 * What belongs to a change in Hive's own database is written before it is sent. Were Hive closed in
 * between, a meal would else stay off with nobody knowing why. `undo` takes it back when the change
 * surely did not happen.
 */
function prepare({ starts = [], paused }: PlanChange): { undo: () => void } {
  const before = storedSettings().paused;
  keepOverrides(starts);
  if (paused) writeSettings({ paused });
  return {
    undo: () => {
      forgetOverrides(starts.map(({ id }) => id));
      if (paused) writeSettings({ paused: before });
    },
  };
}

function finish({ ends = [], paused }: PlanChange): void {
  forgetOverrides(ends);
  if (paused === null) writeSettings({ paused: null });
}

export async function changePlan(change: PlanChange): Promise<PlanResult> {
  const status = await readBeforeSending();
  const before = readPlan(status.plan);
  if (before === null || status.plan === null) {
    throw new ServiceError('Hive can’t read this feeder’s schedule, so it doesn’t change it.');
  }
  if (!samePlan(before, readPlan(change.shown))) return { state: 'changed-elsewhere' };
  const problem = planProblem(before, change.next, status.maxPortions);
  if (problem) throw new ServiceError(problem);
  if (samePlan(before, change.next)) {
    finish(change);
    return { state: 'saved' };
  }

  const plan = writePlan(change.next);
  const oneDay = storedOverrides().length > 0;
  const prepared = prepare(change);
  const logId = addLog({
    kind: 'plan',
    result: 'unknown',
    note: change.note,
    planBefore: status.plan,
    planAfter: plan,
    oneDay,
  });
  try {
    await sendCommand({ code: 'meal_plan', value: plan });
  } catch (error) {
    if (!(error instanceof TuyaError)) throw error;
    if (error.problem === 'refused' || error.signIn) {
      setLogResult(logId, 'failed');
      prepared.undo();
      throw error;
    }
    // No answer: it may have arrived. The feeder itself tells.
  }
  if (!(await shows(change.next))) return { state: 'unconfirmed' };
  setLogResult(logId, 'reported');
  finish(change);
  return { state: 'saved' };
}

export function useChangePlan() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    scope: planScope,
    mutationFn: changePlan,
    onSettled: () => refreshLocal(queryClient),
  });
}

/** What became of a change the feeder had not confirmed. */
export type Checked = 'saved' | 'not-changed' | 'changed-elsewhere';

/** Looks once more. Nothing is sent. */
export async function checkLastChange(): Promise<Checked> {
  const change = lastPlanChange();
  const plan = readPlan((await readFeeder()).plan);
  if (!change || change.result !== 'unknown') return 'saved';
  if (samePlan(plan, readPlan(change.planAfter))) {
    setLogResult(change.id, 'reported');
    return 'saved';
  }
  setLogResult(change.id, 'failed');
  return samePlan(plan, readPlan(change.planBefore)) ? 'not-changed' : 'changed-elsewhere';
}

export function useCheckLastChange() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    scope: planScope,
    mutationFn: checkLastChange,
    onSettled: () => refreshLocal(queryClient),
  });
}

const overridesQuery = () =>
  queryOptions({
    queryKey: feederKeys.overrides(),
    queryFn: async (): Promise<Override[]> => storedOverrides(),
  });

export const useOverrides = () => useQuery(overridesQuery());

export type PutBackReport = { restored: Override[]; lost: Override[] };

/**
 * Ends the one-day changes whose time has passed. The feeder is asked only when there is something
 * to end, and written only when it still has exactly what Hive left there.
 */
export async function putBackOver(now = new Date()): Promise<PutBackReport> {
  const overrides = storedOverrides();
  const none: PutBackReport = { restored: [], lost: [] };
  if (!overrides.some((override) => endOf(override) <= now)) return none;

  const status = await readFeeder();
  const plan = readPlan(status.plan);
  const order = dayOrderOf(status.productId);
  if (plan === null || order === null || status.plan === null) return none;
  const { next, done, lost } = putBack(plan, overrides, now, order);
  // It is not Hive's any more: whoever changed it decides.
  forgetOverrides(lost.map(({ id }) => id));
  const ids = done.map(({ id }) => id);
  if (next === null) {
    forgetOverrides(ids);
    return { restored: [], lost };
  }
  const { state } = await changePlan({
    shown: status.plan,
    next,
    note: 'Put back after a one-day change',
    ends: ids,
  });
  return { restored: state === 'saved' ? done : [], lost };
}

const putBackOptions = (queryClient: QueryClient) =>
  mutationOptions({
    networkMode: 'always',
    retry: false,
    scope: planScope,
    mutationFn: () => putBackOver(),
    onSettled: () => refreshLocal(queryClient),
  });

export const usePutBackOver = () => useMutation(putBackOptions(useQueryClient()));

/** The same without a screen. It waits for a change that is on its way, and the next waits for it. */
export const putBackInQueue = (queryClient: QueryClient): Promise<PutBackReport> =>
  queryClient.getMutationCache().build(queryClient, putBackOptions(queryClient)).execute();
