// Asking the tax office, against a real database; only the network is mocked.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { runMutation } from '@/lib/db/testing/hooks';
import { pending } from '@/lib/events';

import { fetchFiscal } from './fiscal-client';
import {
  useAddReceipt,
  useEditReceiptNote,
  useMiscounted,
  useLeaveOut,
  useReceipts,
  useSyncReceipts,
} from './receipt-queries';
import { syncOpenReceipts, syncReceipt } from './receipt-sync';
import { walletReceipts } from './schema';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('./fiscal-client', () => ({ fetchFiscal: jest.fn() }));
jest.mock('./receipt-zip-file', () => ({ pickZipFolder: jest.fn(), saveZip: jest.fn() }));

type Row = typeof walletReceipts.$inferInsert;
const seed = (id: string, over: Partial<Row> = {}) =>
  getDb()
    .insert(walletReceipts)
    .values({ id, url: urlOf(id), sourceKey: id, addedAt: 1, ...over })
    .run();
const urlOf = (id: string) => `https://suf.purs.gov.rs/v/?vl=${id}`;
const row = (id: string) =>
  getDb()
    .select()
    .from(walletReceipts)
    .all()
    .find((r) => r.id === id);
const events = () => pending('test-consumer').events.map((e) => e.type);
const asked = () => jest.mocked(fetchFiscal).mock.calls.map(([url]) => url.split('vl=')[1]);

const body = (over: object = {}) => ({
  kind: 'body' as const,
  text: JSON.stringify({
    invoiceRequest: {
      businessName: 'Maxi',
      buyer: '10:104052135',
      items: [{ name: 'HLEB /KOM', quantity: 1, unitPrice: 100, totalAmount: 100 }],
    },
    invoiceResult: { totalAmount: 100, sdcTime: '2026-12-01T10:00:00Z' },
    ...over,
  }),
});

beforeEach(async () => {
  jest.mocked(fetchFiscal).mockReset();
  await openTestDatabase();
});

describe('syncReceipt', () => {
  it('saves a read receipt with its event, once', async () => {
    seed('a');
    jest.mocked(fetchFiscal).mockResolvedValue(body());

    expect(await Promise.all([syncReceipt('a'), syncReceipt('a')])).toEqual(['ok', 'ok']);
    expect(asked()).toEqual(['a']);
    expect(row('a')).toMatchObject({ status: 'ok', total: 10000, attempts: 0, nextTryAt: null });
    expect(events()).toEqual(['receipt.scanned']);
    expect(await syncReceipt('a')).toBe('skipped');
  });

  it('keeps an owner chosen while the answer was on its way', async () => {
    seed('a');
    jest.mocked(fetchFiscal).mockImplementation(async () => {
      getDb().update(walletReceipts).set({ buyerTin: null, ownerManual: true }).run();
      return body();
    });

    await syncReceipt('a');
    expect(row('a')).toMatchObject({ status: 'ok', buyerTin: null, ownerManual: true });
  });

  it('forgets a receipt that was deleted while it was asked about', async () => {
    seed('a');
    jest.mocked(fetchFiscal).mockImplementation(async () => {
      getDb().delete(walletReceipts).run();
      return body();
    });

    expect(await syncReceipt('a')).toBe('skipped');
    expect(events()).toEqual([]);
  });

  it('does not take an empty answer for a receipt, and asks again about one that was', async () => {
    seed('new');
    seed('stuck', { status: 'ok' });
    const empty = '{"isValid":false,"invoiceRequest":{},"invoiceResult":{}}';
    jest.mocked(fetchFiscal).mockResolvedValue({ kind: 'body', text: empty });
    expect(await syncReceipt('new')).toBe('failed');
    expect(await syncReceipt('stuck')).toBe('failed');

    jest.mocked(fetchFiscal).mockResolvedValue(body());
    expect(await syncReceipt('stuck')).toBe('ok');
  });

  it.each([1, 2, 3])('publishes nothing for a receipt of type %i, which nobody paid', async (t) => {
    seed('a');
    const request = { businessName: 'Restoran', invoiceType: t };
    jest.mocked(fetchFiscal).mockResolvedValue(body({ invoiceRequest: request }));

    expect(await syncReceipt('a')).toBe('ok');
    expect(row('a')?.kind).not.toBe('normal');
    expect(events()).toEqual([]);
  });

  it('tells other modules that a receipt is an advance', async () => {
    seed('a');
    const request = { businessName: 'Salon', invoiceType: 4 };
    jest.mocked(fetchFiscal).mockResolvedValue(body({ invoiceRequest: request }));

    await syncReceipt('a');
    expect(pending('test-consumer').events[0]).toMatchObject({ payload: { kind: 'advance' } });
  });

  it('publishes a receipt whose items could not be read, with its total', async () => {
    seed('a');
    jest.mocked(fetchFiscal).mockResolvedValue(body({ invoiceRequest: { businessName: 'Maxi' } }));

    await syncReceipt('a');
    expect(pending('test-consumer').events[0]).toMatchObject({
      payload: { total: 10000, items: [] },
    });
  });
});

describe('syncOpenReceipts', () => {
  it('asks the newest first and stops when the phone is offline', async () => {
    for (let i = 0; i < 9; i += 1) seed(`r${i}`, { addedAt: i });
    jest.mocked(fetchFiscal).mockResolvedValue({ kind: 'offline' });

    const summary = await syncOpenReceipts();
    expect(asked()).toEqual(['r8', 'r7', 'r6']);
    expect(summary.offline).toBe(3);
    expect(row('r8')).toMatchObject({ status: 'pending', attempts: 0, nextTryAt: null });
  });

  it('leaves a receipt alone until its time comes, unless it is told to ask', async () => {
    seed('a');
    jest.mocked(fetchFiscal).mockResolvedValue({ kind: 'http', code: 503 });
    await syncOpenReceipts();
    await syncOpenReceipts();
    expect(asked()).toEqual(['a']);
    expect(row('a')).toMatchObject({ status: 'pending', attempts: 1 });

    await syncOpenReceipts({ force: true });
    expect(asked()).toEqual(['a', 'a']);
  });

  it('stops asking by itself about a receipt that failed for a week', async () => {
    seed('a', { status: 'failed', attempts: 7 });
    jest.mocked(fetchFiscal).mockResolvedValue({ kind: 'http', code: 404 });
    await syncOpenReceipts();
    expect(asked()).toEqual([]);
  });

  it('goes on after a receipt that could not be saved', async () => {
    seed('good', { addedAt: 1 });
    seed('bad', { addedAt: 2 });
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest
      .mocked(fetchFiscal)
      .mockImplementation((url) =>
        url.endsWith('bad') ? Promise.reject(new Error('broken')) : Promise.resolve(body()),
      );

    expect((await syncOpenReceipts()).ok).toBe(1);
    expect(row('good')?.status).toBe('ok');
  });
});

describe('the Receipts tab', () => {
  const setup = () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return wrapper;
  };

  it('shows a receipt as read as soon as it is, without pulling to refresh', async () => {
    seed('a');
    jest.mocked(fetchFiscal).mockResolvedValue(body());
    const useTab = () => ({ list: useReceipts(), sync: useSyncReceipts() });
    const { result } = await renderHook(useTab, { wrapper: setup() });

    await waitFor(() => expect(result.current.list.data?.[0]?.status).toBe('ok'));
  });

  it('does not ask the tax office again when a receipt is changed', async () => {
    seed('a');
    jest.mocked(fetchFiscal).mockResolvedValue({ kind: 'http', code: 404 });
    const useTab = () => ({
      list: useReceipts(),
      sync: useSyncReceipts(),
      note: useEditReceiptNote(),
    });
    const { result } = await renderHook(useTab, { wrapper: setup() });
    await waitFor(() => expect(result.current.list.data?.[0]?.status).toBe('failed'));

    await act(() => result.current.note.mutateAsync({ id: 'a', note: 'Trip' }));
    await waitFor(() => expect(result.current.list.data?.[0]?.note).toBe('Trip'));
    expect(asked()).toEqual(['a']);
  });
});

describe('useAddReceipt', () => {
  it('asks only about the new receipt, ahead of older ones still waiting', async () => {
    seed('old');
    jest.mocked(fetchFiscal).mockResolvedValue(body());
    const added = await runMutation(useAddReceipt, 'suf.purs.gov.rs/v/?vl=NEW');
    expect(added).toMatchObject({ duplicate: false, sync: 'ok' });
    expect(asked()).toEqual(['NEW']);
  });
});

describe('receipts saved before proforma was known', () => {
  it('are found by their printed header and left out only when the user says so', async () => {
    seed('meal', { status: 'ok', total: 60000, journal: '-- ПРОМЕТ ПРОДАЈА --\nПРЕДРАЧУН 5' });
    seed('proforma', { status: 'ok', total: 60000, journal: '---- ПРЕДРАЧУН ПРОДАЈА ----' });
    const wrapper = new QueryClient();
    const { result } = await renderHook(() => useMiscounted(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={wrapper}>{children}</QueryClientProvider>
      ),
    });
    await waitFor(() => expect(result.current.data).toEqual(['proforma']));
    expect(row('proforma')?.kind).toBe('normal');

    await runMutation(useLeaveOut, ['proforma', 'meal']);
    expect(row('proforma')?.kind).toBe('proforma');
    expect(row('meal')?.kind).toBe('normal');
    expect(events()).toEqual(['receipt.deleted']);
    wrapper.clear();
  });
});
