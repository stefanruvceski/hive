import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState, type AppStateStatus } from 'react-native';

import { useToday } from '@/hooks/use-today';
import { logAppError } from '@/lib/error-log';

import { scheduleKeepReminders, useKeepReminderTap } from './data/keep-notifications';
import { useKeptReceipts } from './data/receipt-queries';
import { syncOpenReceipts } from './data/receipt-sync';
import { WalletStartupSync } from './startup-sync';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('./data/keep-notifications', () => ({
  scheduleKeepReminders: jest.fn(async () => {}),
  useKeepReminderTap: jest.fn(() => null),
}));
jest.mock('./data/receipt-queries');
jest.mock('./data/receipt-sync');
jest.mock('@/hooks/use-today');
jest.mock('@/lib/error-log');

let onChange: (state: AppStateStatus) => void = () => {};
const client = new QueryClient();
const app = () => (
  <QueryClientProvider client={client}>
    <WalletStartupSync />
  </QueryClientProvider>
);
const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-22T09:00:00') });
  jest.clearAllMocks();
  jest.mocked(syncOpenReceipts).mockResolvedValue({} as never);
  jest.mocked(useToday).mockReturnValue('2026-12-22');
  jest.mocked(useKeptReceipts).mockReturnValue({ data: undefined } as never);
  jest.mocked(useKeepReminderTap).mockReturnValue(null);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    onChange = listener as typeof onChange;
    return { remove: jest.fn() };
  });
});

describe('WalletStartupSync', () => {
  it('reads waiting receipts shortly after the app opens, and on coming back', async () => {
    await render(app());
    expect(syncOpenReceipts).not.toHaveBeenCalled();
    await pass(2000);
    expect(syncOpenReceipts).toHaveBeenCalledTimes(1);

    await act(async () => onChange('active'));
    expect(syncOpenReceipts).toHaveBeenCalledTimes(1);
    await pass(2 * 60 * 1000);
    await act(async () => onChange('active'));
    expect(syncOpenReceipts).toHaveBeenCalledTimes(2);
  });

  it('logs a failure instead of crashing the app', async () => {
    jest.mocked(syncOpenReceipts).mockRejectedValue(new Error('locked'));
    await render(app());
    await pass(2000);
    expect(logAppError).toHaveBeenCalledWith('wallet.sync', expect.any(Error));
  });

  it('schedules the reminders of receipts with a last day', async () => {
    jest.mocked(useKeptReceipts).mockReturnValue({
      data: [{ id: 'r1', name: 'Gigatron', keepUntil: '2026-12-30' }],
    } as never);
    await render(app());
    expect(scheduleKeepReminders).toHaveBeenCalledWith([
      expect.objectContaining({ receiptId: 'r1', at: new Date(2026, 11, 29, 10) }),
    ]);
  });

  it('opens the receipt of a tapped reminder once', async () => {
    jest.mocked(useKeepReminderTap).mockReturnValue({ receiptId: 'r1', key: 'k1' });
    const view = await render(app());
    await view.rerender(app());
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/wallet/receipt/[id]',
      params: { id: 'r1' },
    });
  });
});
