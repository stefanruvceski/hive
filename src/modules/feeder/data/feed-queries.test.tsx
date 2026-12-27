import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { openTestDatabase } from '@/lib/db/testing';
import { runMutation } from '@/lib/db/testing/hooks';
import { ServiceError } from '@/lib/service-error';

import { useFeedNow } from './feed-queries';
import { readLog } from './log';
import { readFeeder, storedStatus } from './status';
import { connectedTuya } from './test-connect';
import type { FakeTuya } from './test-tuya';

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

let tuya: FakeTuya;

beforeEach(async () => {
  await openTestDatabase();
  tuya = await connectedTuya();
});

const feedNow = (portions: number) => runMutation(useFeedNow, portions);
const history = () => readLog().map(({ kind, result, portions }) => [kind, result, portions]);

describe('feeding now', () => {
  it('sends one command and notes it in the history', async () => {
    expect(await feedNow(2)).toMatchObject({ state: 'sent', portions: 2, reportBefore: 1 });
    expect(tuya.commands).toEqual([{ code: 'manual_feed', value: 2 }]);
    expect(history()).toEqual([['feed', 'sent', 2]]);
  });

  it('sends one command for a double tap, also from two screens', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
    }); // prettier-ignore
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const first = await renderHook(useFeedNow, { wrapper });
    const second = await renderHook(useFeedNow, { wrapper });
    await act(async () => {
      await Promise.all([
        first.result.current.mutateAsync(2),
        first.result.current.mutateAsync(2),
        second.result.current.mutateAsync(2),
      ]);
    });
    expect(tuya.commands).toHaveLength(1);
    expect(history()).toEqual([['feed', 'sent', 2]]);

    await feedNow(1);
    expect(tuya.commands).toHaveLength(2);
  });

  it('says that it does not know when no answer comes, and sends nothing again', async () => {
    tuya.onCommand = 'lost';
    expect(await feedNow(2)).toMatchObject({ state: 'unknown' });
    expect(tuya.count('/commands')).toBe(1);
    expect(history()).toEqual([['feed', 'unknown', 2]]);
  });

  it('sends nothing without a connection, not later either', async () => {
    tuya.connected = false;
    await expect(feedNow(2)).rejects.toThrow('Nothing was sent.');
    tuya.connected = true;
    await readFeeder();
    expect(tuya.commands).toEqual([]);
    expect(history()).toEqual([]);
  });

  it('sends nothing to a feeder that is offline', async () => {
    tuya.feeder.online = false;
    await expect(feedNow(2)).rejects.toThrow('The feeder is offline. Nothing was sent.');
    expect(tuya.commands).toEqual([]);
  });

  it.each([0, 13, 1.5, Number.NaN])('refuses %s portions', async (portions) => {
    await expect(feedNow(portions)).rejects.toThrow('This feeder gives 1 to 12 portions');
    expect(tuya.commands).toEqual([]);
  });

  it('notes a refusal as nothing fed', async () => {
    tuya.onCommand = 'refuse';
    await expect(feedNow(2)).rejects.toBeInstanceOf(ServiceError);
    expect(history()).toEqual([['feed', 'failed', 2]]);
  });
});

describe('what the feeder reports', () => {
  it('confirms a feeding only when its number changed to that amount', async () => {
    await feedNow(1); // It said 1 before, so 1 proves nothing.
    await readFeeder();
    expect(history()).toEqual([['feed', 'sent', 1]]);

    await feedNow(3);
    tuya.feeder.status['feed_report'] = 3;
    await readFeeder();
    expect(history()[0]).toEqual(['feed', 'reported', 3]);
  });

  it('is noted on its own when Hive did not feed', async () => {
    await readFeeder();
    tuya.feeder.status['feed_report'] = 2;
    await readFeeder();
    await readFeeder();
    expect(history()).toEqual([['report', 'reported', 2]]);
  });

  it('is kept as the last known state, without anything secret', async () => {
    await readFeeder();
    expect(storedStatus()).toMatchObject({
      online: true,
      report: 1,
      maxPortions: 12,
      signIn: false,
    });
    expect(JSON.stringify(storedStatus())).not.toMatch(/TEST_/);
  });

  it('remembers that the login stopped working', async () => {
    await readFeeder();
    tuya.renewable = false;
    tuya.accessToken = 'ENDED';
    await expect(readFeeder()).rejects.toThrow('Sign in to Tuya again.');
    expect(storedStatus()).toMatchObject({ signIn: true, report: 1 });
  });
});
