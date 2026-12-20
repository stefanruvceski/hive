import { renderHook, waitFor } from '@testing-library/react-native';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import { enableForeignKeys } from '@/lib/db/client';

import { useDatabaseReady } from './use-database-ready';

jest.mock('drizzle-orm/expo-sqlite/migrator', () => ({ migrate: jest.fn() }));
jest.mock('@/lib/db/client', () => ({ getDb: jest.fn(), enableForeignKeys: jest.fn() }));
jest.mock('@/lib/db/migrations/migrations', () => ({}));

const order: string[] = [];

beforeEach(() => {
  jest.clearAllMocks();
  order.length = 0;
  jest.mocked(enableForeignKeys).mockImplementation(() => void order.push('foreign keys'));
});

describe('useDatabaseReady', () => {
  it('switches foreign keys on only after the migrations', async () => {
    jest.mocked(migrate).mockImplementation(async () => void order.push('migrate'));
    const { result } = await renderHook(() => useDatabaseReady());

    await waitFor(() => expect(result.current.success).toBe(true));
    expect(order).toEqual(['migrate', 'foreign keys']);
  });

  it('reports a failed migration and leaves foreign keys alone', async () => {
    jest.mocked(migrate).mockRejectedValue(new Error('bad migration'));
    const { result } = await renderHook(() => useDatabaseReady());

    await waitFor(() => expect(result.current.error?.message).toBe('bad migration'));
    expect(result.current.success).toBe(false);
    expect(enableForeignKeys).not.toHaveBeenCalled();
  });
});
