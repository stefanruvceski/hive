import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { openTestDatabase } from '@/lib/db/testing';
import { runMutation } from '@/lib/db/testing/hooks';

import { readLog } from './log';
import { keepOverrides, storedOverrides } from './overrides';
import { checkLastChange, type PlanChange, putBackOver, useChangePlan } from './plan-queries';
import { storedSettings } from './settings-queries';
import { storedStatus } from './status';
import { connectedTuya } from './test-connect';
import { type FakeTuya, testPlan } from './test-tuya';
import { wait } from './wait';
import { dayOrderOf } from '../domain/day-order';
import { readPlan, writePlan } from '../domain/meal-plan';
import { type Override, withOverride } from '../domain/overrides';
import { addMeal, pausePlan, replaceMeal } from '../domain/plan-edits';
import { meal, MONDAY, sundayProduct } from '../domain/test-data';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-secure-store', () => {
  const kept = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => kept.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => void kept.set(key, value)),
    deleteItemAsync: jest.fn(async (key: string) => void kept.delete(key)),
  };
});
let mockRequest = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => `00000000-0000-4000-8000-${String((mockRequest += 1)).padStart(12, '0')}`,
}));
jest.mock('./phone-crypto', () => ({
  phoneCrypto:
    jest.requireActual<typeof import('../domain/test-crypto')>('../domain/test-crypto').nodeCrypto,
  newNonce: () => new TextEncoder().encode('ABCDEFGHJKMN'),
}));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('./wait', () => ({ wait: jest.fn(async () => undefined) }));

let tuya: FakeTuya;
const plan = readPlan(testPlan)!;
const [breakfast, dinner] = plan as [(typeof plan)[0], (typeof plan)[0]];

beforeEach(async () => {
  await openTestDatabase();
  tuya = await connectedTuya();
});

const change = (over: Partial<PlanChange> = {}) =>
  runMutation(useChangePlan, {
    shown: testPlan,
    next: replaceMeal(plan, 0, meal('08:00', 1)),
    note: 'Moved 07:30 to 08:00',
    ...over,
  });
const onFeeder = () => readPlan(String(tuya.feeder.status['meal_plan']));
const history = () => readLog().map(({ kind, result, note }) => [kind, result, note]);

describe('changing the schedule', () => {
  it('sends the whole list once and is saved when the feeder shows it', async () => {
    tuya.staleReads = 0;
    expect(await change()).toEqual({ state: 'saved' });
    expect(tuya.commands).toEqual([
      { code: 'meal_plan', value: writePlan([meal('08:00', 1), dinner]) },
    ]);
    expect(history()).toEqual([['plan', 'reported', 'Moved 07:30 to 08:00']]);
    expect(readPlan(storedStatus()!.plan)).toEqual([meal('08:00', 1), dinner]);
  });

  it('waits while the feeder still shows the old one, and sends nothing again', async () => {
    // The first read is the one before the change.
    tuya.onRead = () => {
      if (tuya.commands.length === 1 && tuya.staleReads === 0) {
        tuya.staleReads = 3;
        tuya.onRead = () => undefined;
      }
    };
    jest.mocked(wait).mockClear();
    expect(await change()).toEqual({ state: 'saved' });
    expect(jest.mocked(wait).mock.calls.length).toBeGreaterThan(1);
    expect(tuya.commands).toHaveLength(1);
  });

  it('never says "saved" when the feeder does not show it', async () => {
    tuya.onRead = () => {
      if (tuya.commands.length > 0) tuya.staleReads = 99;
    };
    expect(await change()).toEqual({ state: 'unconfirmed' });
    expect(history()).toEqual([['plan', 'unknown', 'Moved 07:30 to 08:00']]);

    // "Check again" only looks.
    expect(await checkLastChange()).toBe('not-changed');
    expect(history()[0]?.[1]).toBe('failed');
    expect(tuya.commands).toHaveLength(1);
  });

  it('finds out by itself what became of a change that got no answer', async () => {
    tuya.onCommand = 'lost';
    expect(await change()).toEqual({ state: 'saved' });
    expect(tuya.count('/commands')).toBe(1);
  });

  it('confirms a late change with "Check again"', async () => {
    tuya.onRead = () => {
      if (tuya.commands.length > 0) tuya.staleReads = 99;
    };
    await change();
    tuya.onRead = () => {
      tuya.staleReads = 0;
    };
    expect(await checkLastChange()).toBe('saved');
    expect(history()[0]?.[1]).toBe('reported');
  });

  it('overwrites nothing that was changed in the Tuya app meanwhile', async () => {
    tuya.feeder.status['meal_plan'] = writePlan([...plan, meal('12:00')]);
    expect(await change()).toEqual({ state: 'changed-elsewhere' });
    expect(tuya.commands).toEqual([]);
    expect(history()).toEqual([]);
    // The screens show the new one.
    expect(readPlan(storedStatus()!.plan)).toHaveLength(3);
  });

  it('does not mind that the feeder sorts its meals', async () => {
    tuya.feeder.status['meal_plan'] = writePlan([dinner, breakfast]);
    expect(await change()).toEqual({ state: 'saved' });
  });

  it('writes nothing over a schedule it can not read', async () => {
    delete tuya.feeder.status['meal_plan'];
    await expect(change()).rejects.toThrow('can’t read this feeder’s schedule');
    tuya.feeder.status['meal_plan'] = 'fwUy';
    await expect(change()).rejects.toThrow('can’t read this feeder’s schedule');
    expect(tuya.commands).toEqual([]);
  });

  it('refuses an empty schedule and more than the feeder gives', async () => {
    await expect(change({ next: [] })).rejects.toThrow('can’t be deleted');
    await expect(change({ next: [meal('08:00', 13)] })).rejects.toThrow('1 to 12 portions');
    expect(tuya.commands).toEqual([]);
  });

  it('is undone by sending the schedule from before', async () => {
    await change();
    const [entry] = readLog();
    const undo = { shown: entry!.planAfter!, next: readPlan(entry!.planBefore)!, note: 'Undo' };
    expect(await runMutation(useChangePlan, undo)).toEqual({ state: 'saved' });
    expect(onFeeder()).toEqual(plan);
    expect(tuya.feeder.status['meal_plan']).toBe(testPlan);
  });
});

describe('what belongs to a change', () => {
  const pause: Partial<PlanChange> = {
    next: pausePlan(plan),
    paused: { at: '2026-12-28T10:00:00.000Z', plan: testPlan },
  };

  it('is kept before it is sent, so a closed app can not lose it', async () => {
    let atSending = null;
    const send = tuya.onRead;
    tuya.onRead = () => {
      atSending ??= tuya.commands.length > 0 ? storedSettings().paused : null;
      send();
    };
    await change(pause);
    expect(atSending).toEqual(pause.paused);
    expect(storedSettings().paused).toEqual(pause.paused);

    await change({ shown: writePlan(pausePlan(plan)), next: plan, paused: null });
    expect(storedSettings().paused).toBeNull();
  });

  it('is taken back when the change surely did not happen', async () => {
    tuya.onCommand = 'refuse';
    await expect(change(pause)).rejects.toThrow('Tuya refused this (2003).');
    expect(storedSettings().paused).toBeNull();
    expect(onFeeder()).toEqual(plan);
  });
});

describe('putting back a one-day change', () => {
  const order = dayOrderOf(sundayProduct)!;
  const skip: Override = {
    id: 'skip',
    kind: 'skip',
    date: '2026-12-28',
    time: '07:30',
    original: breakfast,
    temporary: null,
  };
  const over = new Date('2026-12-28T08:00:00');

  async function skipped() {
    await change({ next: withOverride(plan, [], skip, order)!, starts: [skip] });
    expect(onFeeder()?.[0]?.days).toBe(0x7f & ~MONDAY);
    expect(storedOverrides()).toEqual([skip]);
    tuya.commands.length = 0;
    tuya.calls.length = 0;
  }

  it('does nothing, and asks nothing, before its time', async () => {
    await skipped();
    await putBackOver(new Date('2026-12-28T07:35:00'));
    expect(tuya.calls).toHaveLength(0);
  });

  it('happens once', async () => {
    await skipped();
    expect(await putBackOver(over)).toEqual({ restored: [skip], lost: [] });
    expect(tuya.feeder.status['meal_plan']).toBe(testPlan);
    expect(storedOverrides()).toEqual([]);
    await putBackOver(over);
    expect(tuya.commands).toHaveLength(1);
  });

  it('leaves a schedule alone that was changed in the Tuya app, and says so', async () => {
    await skipped();
    const elsewhere = [meal('07:30', 4, { days: 0x3f }), dinner];
    tuya.feeder.status['meal_plan'] = writePlan(elsewhere);
    expect(await putBackOver(over)).toEqual({ restored: [], lost: [skip] });
    expect(onFeeder()).toEqual(elsewhere);
    expect(tuya.commands).toEqual([]);
    expect(storedOverrides()).toEqual([]);
  });

  it('stays waiting while the feeder can not be reached', async () => {
    await skipped();
    tuya.connected = false;
    await expect(putBackOver(over)).rejects.toThrow('Can’t reach Tuya');
    tuya.connected = true;
    tuya.feeder.online = false;
    await expect(putBackOver(over)).rejects.toThrow('offline');
    expect(storedOverrides()).toEqual([skip]);
  });

  it('is found done when the app was closed right after it was sent', async () => {
    keepOverrides([skip]);
    expect(await putBackOver(over)).toEqual({ restored: [], lost: [] });
    expect(storedOverrides()).toEqual([]);
    expect(tuya.commands).toEqual([]);
  });
});

it('runs two changes one after the other, so neither undoes the other', async () => {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = await renderHook(() => [useChangePlan(), useChangePlan()] as const, {
    wrapper,
  });
  const add = (time: string) => ({ shown: testPlan, next: addMeal(plan, meal(time)), note: time });
  let states: string[] = [];
  await act(async () => {
    const [first, second] = result.current;
    const results = await Promise.all([
      first.mutateAsync(add('12:00')),
      second.mutateAsync(add('13:00')),
    ]);
    states = results.map(({ state }) => state);
  });
  // The second one was made for a schedule that is no longer there.
  expect(states).toEqual(['saved', 'changed-elsewhere']);
  expect(tuya.commands).toHaveLength(1);
});
