import { getDb } from '@/lib/db/client';
import { coreEvents } from '@/lib/db/schema';
import { openTestDatabase } from '@/lib/db/testing';

import { consume, type HiveEvent, onEvents, pending, publish } from './index';
import { EVENT_MAX_AGE_MS } from './outbox';
import { drizzleEventStore } from './store';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

const scanned = (receiptId: string): HiveEvent => ({
  type: 'receipt.scanned',
  payload: {
    version: 1,
    receiptId,
    sourceRef: `vl-${receiptId}`,
    shop: 'Shop',
    pib: null,
    total: 100,
    currency: 'RSD',
    issuedAt: '2026-12-01T10:00:00.000Z',
    items: [],
  },
});

const ids = (events: HiveEvent[]) => events.map((e) => e.payload.receiptId);

beforeEach(() => openTestDatabase());

describe('event outbox in SQLite', () => {
  it('stores events with the data that published them, and delivers each once', () => {
    getDb().transaction((tx) => {
      publish(tx, scanned('a'));
      publish(tx, scanned('b'));
    });
    const seen: string[] = [];

    expect(consume('money', (e) => void seen.push(e.payload.receiptId))).toBe(2);
    expect(consume('money', (e) => void seen.push(e.payload.receiptId))).toBe(0);
    expect(seen).toEqual(['a', 'b']);
  });

  it('keeps no event when the transaction that published it rolls back', () => {
    expect(() =>
      getDb().transaction((tx) => {
        publish(tx, scanned('lost'));
        throw new Error('save failed');
      }),
    ).toThrow('save failed');

    expect(pending('money').events).toEqual([]);
  });

  it('wakes listeners after a commit, never for a rolled-back publish', async () => {
    const listener = jest.fn();
    const off = onEvents(listener);
    expect(() =>
      getDb().transaction((tx) => {
        publish(tx, scanned('lost'));
        throw new Error('save failed');
      }),
    ).toThrow('save failed');
    await Promise.resolve();
    expect(listener).not.toHaveBeenCalled();

    getDb().transaction((tx) => publish(tx, scanned('kept')));
    await Promise.resolve();
    expect(listener).toHaveBeenCalledTimes(1);
    off();
  });

  it('re-delivers a batch whose handler threw, without moving the cursor', () => {
    getDb().transaction((tx) => publish(tx, scanned('a')));

    expect(() =>
      consume('money', () => {
        throw new Error('crash');
      }),
    ).toThrow('crash');

    expect(pending('money')).toEqual({ registered: false, events: [scanned('a')] });
    expect(consume('money', () => undefined)).toBe(1);
    expect(pending('money')).toEqual({ registered: true, events: [] });
  });

  it('deletes events every consumer has read, and events past the age limit', () => {
    const store = drizzleEventStore(getDb());
    store.append({
      type: 'receipt.scanned',
      version: 1,
      payload: scanned('old').payload,
      createdAt: 0,
    });
    consume('wallet-seen', () => undefined);
    // Nothing goes before every expected consumer has registered (ADR 0003).
    consume('money', () => undefined);
    getDb().transaction((tx) => publish(tx, scanned('new')));

    // `wallet-seen` has not read "new" yet, so only the events before its cursor go.
    expect(ids(pending('wallet-seen').events)).toEqual(['new']);
    expect(
      getDb()
        .select()
        .from(coreEvents)
        .all()
        .map((e) => e.id),
    ).toHaveLength(1);

    store.deleteOlderThan(Date.now() + EVENT_MAX_AGE_MS);
    expect(getDb().select().from(coreEvents).all()).toEqual([]);
  });

  it('reports the smallest cursor of all consumers', () => {
    const store = drizzleEventStore(getDb());
    expect(store.minCursor()).toBeNull();
    store.setCursor('a', 5);
    store.setCursor('b', 3);
    store.setCursor('b', 7);

    expect(store.minCursor()).toBe(5);
    expect(store.cursor('b')).toBe(7);
    expect(store.cursor('none')).toBeNull();
  });
});
