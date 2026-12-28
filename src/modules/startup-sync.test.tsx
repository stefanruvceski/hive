import { act, render } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { getDb, optimizeDb } from '@/lib/db/client';
import { settings } from '@/lib/db/schema';
import { takeDailySnapshot } from '@/lib/db/snapshots';
import { openTestDatabase } from '@/lib/db/testing';
import { consume, pending } from '@/lib/events';

import { tidyPictures } from './prints/data/queries';
import { StartupSync } from './startup-sync';
import { republishForNewConsumer } from './startup-sync-backfill';
import { walletReceipts } from './wallet/data/schema';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('@/lib/db/client', () => {
  const actual = jest.requireActual('@/lib/db/client');
  return { ...actual, optimizeDb: jest.fn() };
});
jest.mock('@/lib/db/snapshots', () => ({ takeDailySnapshot: jest.fn(async () => undefined) }));
jest.mock('./prints/data/queries', () => ({ tidyPictures: jest.fn() }));
// Each app's own sync is tested in its module.
jest.mock('./feeder/startup-sync', () => ({ FeederStartupSync: () => null }));
jest.mock('./habits/startup-sync', () => ({ HabitsStartupSync: () => null }));
jest.mock('./health/startup-sync', () => ({ HealthStartupSync: () => null }));
jest.mock('./money/startup-sync', () => ({ MoneyStartupSync: () => null }));
jest.mock('./prints/startup-sync', () => ({ PrintsStartupSync: () => null }));
jest.mock('./split/startup-sync', () => ({ SplitStartupSync: () => null }));
jest.mock('./wallet/startup-sync', () => ({ WalletStartupSync: () => null }));

beforeEach(() => openTestDatabase());

describe('StartupSync', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('copies the database once the app has settled, not while it starts', async () => {
    await render(<StartupSync />);
    expect(takeDailySnapshot).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(10_000));
    expect(takeDailySnapshot).toHaveBeenCalledTimes(1);
  });

  it('lets old pictures of prints go, and copies the database although that fails', async () => {
    jest.mocked(takeDailySnapshot).mockClear();
    jest.mocked(tidyPictures).mockClear();
    jest.mocked(tidyPictures).mockImplementationOnce(() => {
      throw new Error('no such folder');
    });
    await render(<StartupSync />);
    await act(async () => jest.advanceTimersByTime(10_000));
    expect(tidyPictures).toHaveBeenCalledTimes(1);
    expect(takeDailySnapshot).toHaveBeenCalledTimes(1);
  });

  it('lets SQLite tidy up when the app goes to the background', async () => {
    const add = jest.spyOn(AppState, 'addEventListener').mockClear();
    await render(<StartupSync />);
    for (const [, listener] of add.mock.calls) listener('inactive');
    expect(optimizeDb).not.toHaveBeenCalled();
    await act(async () => {
      for (const [, listener] of add.mock.calls) listener('background');
    });
    expect(optimizeDb).toHaveBeenCalledTimes(1);
  });
});

describe('receipts whose events are gone', () => {
  const addReceipt = () =>
    getDb()
      .insert(walletReceipts)
      .values({
        id: 'r1',
        sourceKey: 'vl-r1',
        url: 'https://suf.purs.gov.rs/v/?vl=r1',
        status: 'ok',
        company: 'Shop',
        time: '2026-01-05T10:00:00',
        total: 500,
        addedAt: 1,
      })
      .run();

  it('are offered to Money once more, one time', () => {
    addReceipt();
    republishForNewConsumer();
    republishForNewConsumer();

    expect(pending('money').events.map((e) => e.payload.receiptId)).toEqual(['r1']);
    expect(getDb().select().from(settings).all()).toHaveLength(1);
  });

  it('are left alone when Money already follows Wallet', () => {
    consume('money', () => undefined);
    addReceipt();
    republishForNewConsumer();

    expect(pending('money').events).toEqual([]);
  });
});
