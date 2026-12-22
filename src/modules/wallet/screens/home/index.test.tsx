import { act, render, screen, userEvent } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useBusinesses } from '@/hooks/use-businesses';
import { ApiError } from '@/lib/api';

import { WalletHome } from './index';
import { rememberDeletedCard } from '../../data/deleted-card';
import { rememberDeletedReceipt } from '../../data/deleted-receipt';
import { useShopGroups } from '../../data/price-queries';
import { useCards, useRestoreCard } from '../../data/queries';
import {
  useAddReceipt,
  useExportReceipts,
  useLeaveOut,
  useMiscounted,
  useReceipts,
  useRestoreReceipt,
  useSyncReceipts,
} from '../../data/receipt-queries';
import { useStackedRow } from '../components/use-stacked-row';
import { card, loaded, receipt } from '../test-data';

jest.mock('../../data/queries');
jest.mock('../components/use-stacked-row', () => ({
  ...jest.requireActual('../components/use-stacked-row'),
  useStackedRow: jest.fn(() => false),
}));
jest.mock('../../data/receipt-queries');
jest.mock('../../data/price-queries');
jest.mock('@/hooks/use-businesses');
jest.mock('expo-camera', () => ({
  useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
  CameraView: () => null,
}));
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));

const restore = jest.fn();
const restoreReceipt = jest.fn();
const exportReceipts = jest.fn();
type ExportResult = { count: number; folder: string } | null;
type ExportOptions = { onSuccess?: (r: ExportResult) => void; onError?: (e: Error) => void };
/** The export mutation finishing with `result` (or failing with `error`). */
const exportEnds = (result: ExportResult, error?: Error) =>
  exportReceipts.mockImplementation((_today: string, options: ExportOptions) => {
    if (error) options.onError?.(error);
    else options.onSuccess?.(result);
  });
const frame = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const renderHome = () =>
  render(
    <SafeAreaProvider initialMetrics={frame}>
      <WalletHome />
    </SafeAreaProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useLocalSearchParams).mockReturnValue({});
  rememberDeletedCard(null);
  rememberDeletedReceipt(null);
  jest.mocked(useRestoreCard).mockReturnValue({ mutate: restore } as never);
  jest.mocked(useRestoreReceipt).mockReturnValue({ mutate: restoreReceipt } as never);
  jest
    .mocked(useExportReceipts)
    .mockReturnValue({ mutate: exportReceipts, isPending: false } as never);
  jest.mocked(useSyncReceipts).mockReturnValue({ refresh: jest.fn(), isRefreshing: false });
  jest.mocked(useReceipts).mockReturnValue(loaded([]));
  jest.mocked(useShopGroups).mockReturnValue(loaded([]));
  jest.mocked(useBusinesses).mockReturnValue(loaded([]));
  jest.mocked(useAddReceipt).mockReturnValue({ mutate: jest.fn(), isPending: false } as never);
  jest.mocked(useMiscounted).mockReturnValue(loaded([]));
  jest.mocked(useLeaveOut).mockReturnValue({ mutate: jest.fn(), isPending: false } as never);
});

describe('WalletHome', () => {
  it('lists the cards in the order the query returns', async () => {
    jest.mocked(useCards).mockReturnValue(loaded([card('a', { pinned: true }), card('b')]));
    await renderHome();

    expect(screen.getByText('Card a')).toBeOnTheScreen();
    expect(screen.getByText('★ •••• 3931')).toBeOnTheScreen();
    expect(screen.getByText('Card b')).toBeOnTheScreen();
  });

  it('shows no number line for a code that is random characters', async () => {
    jest
      .mocked(useCards)
      .mockReturnValue(
        loaded([
          card('a', { number: 'https://x.test/q?t=3e3cjw==' }),
          card('b', { number: '3e3c' }),
        ]),
      );
    await renderHome();
    expect(screen.queryByText(/••••/)).not.toBeOnTheScreen();
  });

  it('cuts a long card name to its first two words, but shows all of it at accessibility text sizes', async () => {
    jest
      .mocked(useCards)
      .mockReturnValue(loaded([card('a', { name: 'A very long loyalty card' })]));

    jest.mocked(useStackedRow).mockReturnValue(false);
    await renderHome();
    expect(screen.getByText('A very')).toBeOnTheScreen();
    expect(screen.queryByText('A very long loyalty card')).not.toBeOnTheScreen();
    await screen.unmount();

    jest.mocked(useStackedRow).mockReturnValue(true);
    await renderHome();
    expect(screen.getByText('A very long loyalty card').props.numberOfLines).toBeUndefined();
  });

  it('opens a card and the add screen', async () => {
    jest.mocked(useCards).mockReturnValue(loaded([card('a')]));
    await renderHome();
    const user = userEvent.setup();

    await user.press(screen.getByTestId('wallet-card-a'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/wallet/card/[id]',
      params: { id: 'a' },
    });
    await user.press(screen.getByTestId('wallet-add'));
    expect(router.push).toHaveBeenCalledWith('/wallet/card-new');
  });

  it('shows an empty state that offers Add', async () => {
    jest.mocked(useCards).mockReturnValue(loaded([]));
    await renderHome();

    expect(screen.getByTestId('wallet-empty')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId('wallet-empty-add'));
    expect(router.push).toHaveBeenCalledWith('/wallet/card-new');
  });

  it('shows a retryable error with friendly copy', async () => {
    jest.mocked(useCards).mockReturnValue({
      isError: true,
      error: new ApiError(500, 'SELECT failed'),
      refetch: jest.fn(),
    } as never);
    await renderHome();

    expect(screen.getByTestId('wallet-error')).toBeOnTheScreen();
    expect(screen.queryByText(/SELECT failed/)).not.toBeOnTheScreen();
  });

  it('offers Undo for a deleted card and puts the card back', async () => {
    jest.mocked(useCards).mockReturnValue(loaded([]));
    await renderHome();
    const gone = card('x', { name: 'Maxi' });

    await act(async () => rememberDeletedCard(gone));
    expect(screen.getByText('Maxi deleted')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId('wallet-undo'));

    expect(restore).toHaveBeenCalledWith(gone);
    expect(screen.queryByTestId('wallet-undo')).not.toBeOnTheScreen();
  });

  it('switches to the receipts tab', async () => {
    jest.mocked(useCards).mockReturnValue(loaded([card('a')]));
    jest.mocked(useReceipts).mockReturnValue(loaded([receipt('r1')]));
    await renderHome();

    await userEvent.setup().press(screen.getByTestId('wallet-tab-receipts'));

    expect(screen.getByTestId('wallet-receipts-list')).toBeOnTheScreen();
    expect(screen.queryByTestId('wallet-card-a')).not.toBeOnTheScreen();
  });

  it('puts Scan receipt in the header of the receipts tab and opens the camera from it', async () => {
    jest.mocked(useCards).mockReturnValue(loaded([card('a')]));
    jest.mocked(useReceipts).mockReturnValue(loaded([receipt('r1')]));
    await renderHome();
    const user = userEvent.setup();

    expect(screen.queryByTestId('wallet-receipt-scan')).not.toBeOnTheScreen();
    await user.press(screen.getByTestId('wallet-tab-receipts'));
    await user.press(screen.getByTestId('wallet-receipt-scan'));

    expect(screen.getByTestId('wallet-scanner')).toBeOnTheScreen();
    expect(screen.queryByTestId('wallet-add')).not.toBeOnTheScreen();
  });

  it('offers Undo for a deleted receipt and brings it back', async () => {
    jest.mocked(useCards).mockReturnValue(loaded([]));
    await renderHome();
    const gone = receipt('r1');

    await act(async () => rememberDeletedReceipt(gone));
    expect(screen.getByText('Receipt deleted')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId('wallet-undo'));

    expect(restoreReceipt).toHaveBeenCalledWith(gone);
  });

  it('opens the receipt camera at once when sent here from a card', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ tab: 'receipts', scan: '1' });
    jest.mocked(useReceipts).mockReturnValue(loaded([receipt('r1')]));
    jest.mocked(useCards).mockReturnValue(loaded([]));
    await renderHome();

    expect(screen.getByTestId('wallet-scanner')).toBeOnTheScreen();
  });
  it('puts Export receipts in the header of the receipts tab only when there are receipts', async () => {
    jest.mocked(useCards).mockReturnValue(loaded([card('a')]));
    jest.mocked(useReceipts).mockReturnValue(loaded([]));
    await renderHome();
    const user = userEvent.setup();

    expect(screen.queryByTestId('wallet-receipt-export')).not.toBeOnTheScreen();
    await user.press(screen.getByTestId('wallet-tab-receipts'));
    expect(screen.queryByTestId('wallet-receipt-export')).not.toBeOnTheScreen();
  });

  it('exports all receipts into a picked folder and says where they went', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ tab: 'receipts' });
    jest.mocked(useCards).mockReturnValue(loaded([]));
    jest.mocked(useReceipts).mockReturnValue(loaded([receipt('r1'), receipt('r2')]));
    exportEnds({ count: 2, folder: 'Download' });
    await renderHome();

    await userEvent.setup().press(screen.getByTestId('wallet-receipt-export'));

    expect(exportReceipts).toHaveBeenCalledWith(
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      expect.anything(),
    );
    expect(screen.getByTestId('wallet-export-message')).toHaveTextContent(
      'Saved 2 receipts to Download.',
    );
  });

  it('says nothing when the folder picker is cancelled', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ tab: 'receipts' });
    jest.mocked(useCards).mockReturnValue(loaded([]));
    jest.mocked(useReceipts).mockReturnValue(loaded([receipt('r1')]));
    exportEnds(null);
    await renderHome();

    await userEvent.setup().press(screen.getByTestId('wallet-receipt-export'));

    expect(exportReceipts).toHaveBeenCalled();
    expect(screen.queryByTestId('wallet-export-message')).not.toBeOnTheScreen();
  });

  it('says so when the ZIP could not be saved', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ tab: 'receipts' });
    jest.mocked(useCards).mockReturnValue(loaded([]));
    jest.mocked(useReceipts).mockReturnValue(loaded([receipt('r1')]));
    exportEnds(null, new Error('disk full'));
    await renderHome();

    await userEvent.setup().press(screen.getByTestId('wallet-receipt-export'));

    expect(screen.getByTestId('wallet-export-message')).toHaveTextContent(
      'Could not save the receipts.',
    );
  });

  it('cannot start a second export while one is running', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ tab: 'receipts' });
    jest.mocked(useCards).mockReturnValue(loaded([]));
    jest.mocked(useReceipts).mockReturnValue(loaded([receipt('r1')]));
    jest
      .mocked(useExportReceipts)
      .mockReturnValue({ mutate: exportReceipts, isPending: true } as never);
    await renderHome();

    await userEvent.setup().press(screen.getByTestId('wallet-receipt-export'));

    expect(exportReceipts).not.toHaveBeenCalled();
  });

  it('shows how far the export is and lets the user stop it', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ tab: 'receipts' });
    jest.mocked(useCards).mockReturnValue(loaded([]));
    jest.mocked(useReceipts).mockReturnValue(loaded([receipt('r1')]));
    const cancel = jest.fn();
    jest.mocked(useExportReceipts).mockReturnValue({
      mutate: exportReceipts,
      isPending: true,
      progress: { done: 120, total: 800 },
      cancel,
    } as never);
    await renderHome();

    expect(screen.getByTestId('wallet-export-progress')).toHaveTextContent('Saving 120 of 800');
    await userEvent.setup().press(screen.getByTestId('wallet-export-cancel'));
    expect(cancel).toHaveBeenCalled();
  });

  it('exports what the filter shows', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ tab: 'receipts' });
    jest.mocked(useCards).mockReturnValue(loaded([]));
    jest.mocked(useReceipts).mockReturnValue(loaded([receipt('r1')]));
    await renderHome();
    const user = userEvent.setup();
    await user.press(screen.getByTestId('wallet-receipts-filter'));
    await user.press(screen.getByTestId('wallet-receipts-owner-personal'));

    expect(useExportReceipts).toHaveBeenLastCalledWith({ period: 'all', owner: 'personal' });
  });

  it('gives cards that start alike their whole names', async () => {
    jest
      .mocked(useCards)
      .mockReturnValue(
        loaded([card('a', { name: 'Lidl Plus Ana' }), card('b', { name: 'Lidl Plus Marko' })]),
      );
    await renderHome();

    expect(screen.getByText('Lidl Plus Ana')).toBeOnTheScreen();
    expect(screen.getByText('Lidl Plus Marko')).toBeOnTheScreen();
  });

  it('offers Undo for each of two cards deleted one after the other', async () => {
    jest.mocked(useCards).mockReturnValue(loaded([]));
    await renderHome();
    const user = userEvent.setup();
    await act(async () => rememberDeletedCard(card('x', { name: 'Maxi' })));
    await act(async () => rememberDeletedCard(card('y', { name: 'Idea' })));

    expect(screen.getByText('Idea deleted')).toBeOnTheScreen();
    await user.press(screen.getByTestId('wallet-undo'));
    expect(screen.getByText('Maxi deleted')).toBeOnTheScreen();
  });
});
