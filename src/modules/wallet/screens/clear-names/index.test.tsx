// The whole way over the real queries and an in-memory database: ask, paste, look, use, undo.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { showSnackbar } from '@/components/ui/snackbar';
import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { runMutation } from '@/lib/db/testing/hooks';

import { WalletClearNames } from './index';
import { priceBookQuery, useRenameProduct } from '../../data/price-queries';
import { walletProductAliases, walletReceiptItems, walletReceipts } from '../../data/schema';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  usePreventRemove: jest.fn(() => () => undefined),
}));
jest.mock('@/components/ui/snackbar', () => ({ showSnackbar: jest.fn() }));

const user = userEvent.setup();
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const SHORT = 'JOG.MOJA KR.2.8%1KG';
const LONG = 'JOGURT MOJA KRAVICA 2.8% 1KG';
const LIGHT = 'JOG.MOJA KR.1.5%1KG';
const clear = 'Jogurt Moja kravica 2,8% 1 kg';

const buy = (id: string, day: string, names: readonly string[]) => {
  const db = getDb();
  db.insert(walletReceipts)
    .values({
      id,
      url: `https://suf.purs.gov.rs/v/?vl=${id}`,
      sourceKey: id,
      status: 'ok',
      company: 'Delhaize Serbia doo',
      shop: '101-Maxi',
      time: `${day}T10:00:00`,
      addedAt: 1,
    })
    .run();
  db.insert(walletReceiptItems)
    .values(
      names.map((name, position) => ({
        id: `${id}-${position}`,
        receiptId: id,
        position,
        name,
        quantity: 1,
        unitPrice: 18900,
        total: 18900,
        unit: 'KOM',
      })),
    )
    .run();
};

const answer = (...entries: [name: string, ...from: string[]][]) =>
  JSON.stringify({ products: entries.map(([name, ...from]) => ({ name, from })) });

/** No timers and no retries: nothing outlives the test, and a failure shows at once. */
const client = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });

const open = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={client()}>
        <WalletClearNames />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );

const paste = async (text: string) =>
  user.paste(await screen.findByTestId('wallet-clear-names-answer'), text);
/** What Prices has now, read past the screen's own cache and without rendering anything. */
const shown = async () =>
  (await client().fetchQuery(priceBookQuery())).products.map(({ name }) => name).sort();
const row = (key: string) => screen.getByTestId(`wallet-clear-names-row-${key}`);

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
});

describe('WalletClearNames', () => {
  it('goes through the Claude app: send, paste, look, use, and back again', async () => {
    buy('r1', '2026-10-01', [SHORT, 'HLEB', 'SIR']);
    buy('r2', '2026-10-02', [LONG]);
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await open();
    expect(await screen.findByText('4 products to name')).toBeOnTheScreen();
    await user.press(screen.getByTestId('wallet-clear-names-send'));
    const message = String(share.mock.lastCall?.[0].message);
    expect(message).toContain(`${SHORT} | KOM | Maxi`);
    expect(message).not.toMatch(/18900|189|2026/);

    await paste(answer([clear, SHORT, LONG], ['Hleb', 'HLEB'], ['Sir', 'SIR'], ['Mleko', 'MLEKO']));
    expect(screen.getByRole('checkbox', { name: new RegExp(`${clear}.*${LONG}`) })).toBeChecked();
    expect(screen.getByTestId('wallet-clear-names-label-joined')).toBeOnTheScreen();
    expect(screen.queryByTestId('wallet-clear-names-label-check')).toBeNull();
    expect(screen.getByTestId('wallet-clear-names-notes')).toHaveTextContent(/left out: MLEKO/);
    expect(getDb().select().from(walletProductAliases).all()).toEqual([]);

    await user.press(row('sir'));
    expect(row('sir')).not.toBeChecked();
    await user.press(screen.getByRole('button', { name: 'Use 2 names' }));
    // What was switched off is not asked about again right away.
    expect(await screen.findByText('Nothing more to ask')).toBeOnTheScreen();
    expect(await shown()).toEqual(['Hleb', clear, 'SIR']);
    const snackbar = jest.mocked(showSnackbar).mock.lastCall?.[0];
    expect(snackbar).toMatchObject({ message: '2 products named.', actionLabel: 'Undo' });

    snackbar?.onAction?.();
    await waitFor(async () => expect(await shown()).toEqual(['HLEB', LONG, SHORT, 'SIR'].sort()));
    expect(await screen.findByText('3 products to name')).toBeOnTheScreen();
    expect(screen.queryByTestId('wallet-clear-names-back-to-old')).toBeNull();
  });

  it('starts what does not fit together switched off, and joins it only when told to', async () => {
    buy('r1', '2026-10-01', [SHORT, LIGHT]);
    await open();
    await paste(answer(['Jogurt Moja kravica 1 kg', SHORT, LIGHT]));
    expect(screen.getByTestId('wallet-clear-names-label-check')).toBeOnTheScreen();
    expect(screen.getByText(/The sizes differ/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Use 0 names' })).toBeDisabled();

    await user.press(screen.getByRole('checkbox'));
    await user.press(screen.getByRole('button', { name: 'Use 1 name' }));
    expect(await screen.findByText('Every product has a clear name')).toBeOnTheScreen();
    expect(await shown()).toEqual(['Jogurt Moja kravica 1 kg']);
  });

  it('goes on with the rest, which can join what was named before, and puts rounds back one by one', async () => {
    buy('r1', '2026-10-01', [SHORT, 'HLEB']);
    buy('r2', '2026-10-02', [LONG]);
    await open();
    await paste(answer([clear, SHORT]));
    expect(screen.getByTestId('wallet-clear-names-notes')).toHaveTextContent(
      /2 products not in the answer/,
    );
    await user.press(screen.getByTestId('wallet-clear-names-use'));

    expect(await screen.findByText('2 products to name')).toBeOnTheScreen();
    expect(screen.getByTestId('wallet-clear-names-answer')).toHaveDisplayValue('');
    await paste(answer(['Drugo ime', SHORT, LONG], ['Hleb', 'HLEB']));
    await user.press(screen.getByTestId('wallet-clear-names-use'));
    expect(await screen.findByTestId('wallet-clear-names-done')).toBeOnTheScreen();
    expect(await shown()).toEqual(['Hleb', clear]);

    await user.press(screen.getByTestId('wallet-clear-names-back-to-old'));
    expect(await screen.findByText('2 products to name')).toBeOnTheScreen();
    expect(await shown()).toEqual(['HLEB', LONG, clear].sort());
    await user.press(screen.getByTestId('wallet-clear-names-back-to-old'));
    expect(await screen.findByText('3 products to name')).toBeOnTheScreen();
    expect(await shown()).toEqual(['HLEB', SHORT, LONG].sort());
  });

  it('says what to copy when it can’t read the answer, and saves nothing', async () => {
    buy('r1', '2026-10-01', ['HLEB']);
    await open();
    await paste(answer(['Hleb', 'HLEB']).slice(0, -4));
    expect(screen.getByTestId('wallet-clear-names-unread')).toHaveTextContent(/not whole/);
    expect(screen.queryByTestId('wallet-clear-names-use')).toBeNull();
    expect(await shown()).toEqual(['HLEB']);
  });

  it('has nothing to ask without receipts, or when the user named everything', async () => {
    await open();
    expect(await screen.findByTestId('wallet-clear-names-empty')).toBeOnTheScreen();
    await screen.unmount();

    buy('r1', '2026-10-01', ['HLEB']);
    await runMutation(useRenameProduct, { key: 'HLEB', name: 'Naš hleb' });
    await open();
    expect(await screen.findByText('Every product has a clear name')).toBeOnTheScreen();
  });
});
