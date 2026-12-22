// One event a consumer cannot handle must not stop the ones behind it (ADR 0003 §8), on SQLite.
import { getDb } from '@/lib/db/client';
import { coreEventFailures, coreEvents } from '@/lib/db/schema';
import { openTestDatabase } from '@/lib/db/testing';
import { readErrorLog } from '@/lib/error-log';

import { consume, type HiveEvent, pending, publish, setAsideCount } from './index';
import { MAX_ATTEMPTS, RETRY_AFTER_MS } from './outbox';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

const scanned = (receiptId: string, type: 'receipt.scanned' | 'receipt.updated'): HiveEvent => ({
  type,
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

const add = (...ids: string[]) =>
  getDb().transaction((tx) => ids.forEach((id) => publish(tx, scanned(id, 'receipt.scanned'))));

let handled: string[] = [];
let broken = 'bad';
const handler = (event: HiveEvent) => {
  if (event.payload.receiptId === broken) throw new Error('no such category');
  handled.push(event.payload.receiptId);
};

/** Consumes until the bad event is set aside. */
function failUntilSetAside() {
  for (let i = 1; i < MAX_ATTEMPTS; i += 1) {
    expect(() => consume('money', handler)).toThrow('no such category');
  }
  handled = [];
  return consume('money', handler);
}

const now = new Date('2026-12-22T10:00:00Z').getTime();

beforeEach(async () => {
  handled = [];
  broken = 'bad';
  jest.spyOn(Date, 'now').mockReturnValue(now);
  await openTestDatabase();
});
afterEach(() => jest.restoreAllMocks());

describe('an event its consumer cannot handle', () => {
  it('is set aside after a few tries, and the ones behind it go through', () => {
    add('a', 'bad', 'b');

    expect(failUntilSetAside()).toBe(2);
    // "a" twice: the batch that failed was rolled back with it.
    expect(handled).toEqual(['a', 'a', 'b']);
    expect(pending('money')).toEqual({ registered: true, events: [] });
    expect(setAsideCount('money')).toBe(1);
    expect(readErrorLog()).toMatchObject([
      { source: 'event receipt.scanned', message: 'Error: no such category' },
    ]);
  });

  it('is tried again a day later', () => {
    add('bad');
    failUntilSetAside();
    broken = 'nothing';

    expect(consume('money', handler)).toBe(0);
    jest.mocked(Date.now).mockReturnValue(now + RETRY_AFTER_MS);
    expect(consume('money', handler)).toBe(1);
    expect(handled).toEqual(['bad']);
    expect(setAsideCount('money')).toBe(0);
    expect(consume('money', handler)).toBe(0);
    expect(getDb().select().from(coreEvents).all()).toEqual([]);
  });

  it('is forgotten once a newer event about the same receipt went through', () => {
    add('bad');
    failUntilSetAside();
    broken = 'nothing';
    getDb().transaction((tx) => publish(tx, scanned('bad', 'receipt.updated')));

    expect(consume('money', handler)).toBe(1);
    expect(getDb().select().from(coreEventFailures).all()).toEqual([]);
  });

  it('is skipped when its stored text is not JSON', () => {
    getDb()
      .insert(coreEvents)
      .values({ type: 'receipt.scanned', version: 1, payload: '{"cut', createdAt: now })
      .run();
    add('a');

    expect(consume('money', handler)).toBe(1);
  });
});

describe('events waiting for a consumer that never started', () => {
  it('are kept however old they are', () => {
    getDb()
      .insert(coreEvents)
      .values({
        type: 'receipt.scanned',
        version: 1,
        payload: JSON.stringify(scanned('old', 'receipt.scanned').payload),
        createdAt: 0,
      })
      .run();
    // Another consumer's clean-up runs.
    consume('someone-else', () => undefined);

    expect(consume('money', handler)).toBe(1);
    expect(handled).toEqual(['old']);
  });
});

describe('the receipt kind', () => {
  it('reaches the consumer, and an unknown one is not guessed at', () => {
    const seen: (string | undefined)[] = [];
    const base = scanned('a', 'receipt.scanned');
    for (const kind of ['advance', 'mystery', undefined]) {
      getDb()
        .insert(coreEvents)
        .values({
          type: base.type,
          version: 1,
          payload: JSON.stringify({ ...base.payload, kind }),
          createdAt: now,
        })
        .run();
    }
    consume('money', (e) => {
      if (e.type === 'receipt.scanned') seen.push(e.payload.kind);
    });

    expect(seen).toEqual(['advance', undefined]);
  });
});
