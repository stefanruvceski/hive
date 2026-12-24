import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { WalletRunningLow } from './index';
import { usePriceBook } from '../../data/price-queries';
import { type PriceReceipt, pricePoints, products } from '../../domain/price-book';
import { loaded } from '../test-data';

jest.mock('../../data/price-queries');
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-21' }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

const milk = [1, 6, 11, 16].map((day): PriceReceipt => ({
  id: `${day}`,
  status: 'ok',
  addedAt: 0,
  time: `2026-12-${String(day).padStart(2, '0')}T10:00:00`,
  company: 'Alfa',
  shop: 'Alfa',
  tin: null,
  refund: false,
  items: [{ name: 'MLEKO', quantity: 1, unitPrice: 15_900, unit: 'KOM' }],
}));
const book = (receipts: PriceReceipt[]) =>
  loaded({ products: products(pricePoints(receipts), []) }) as never;
const renderScreen = () =>
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}>
      <WalletRunningLow />
    </SafeAreaProvider>,
  );

describe('WalletRunningLow', () => {
  it('lists what is due under its shop, opens its prices and shares the list', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    jest.mocked(usePriceBook).mockReturnValue(book(milk));
    await renderScreen();
    const user = userEvent.setup();

    expect(screen.getByText('159,00 · 5 days ago')).toBeOnTheScreen();
    await user.press(screen.getByTestId('wallet-running-low-mleko'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/wallet/prices/[product]',
      params: { product: 'MLEKO' },
    });
    await user.press(screen.getByTestId('wallet-running-low-share'));
    expect(share.mock.lastCall?.[0]).toMatchObject({ message: expect.stringContaining('MLEKO') });
  });

  it('says when nothing is due, and when receipts cannot be read', async () => {
    jest.mocked(usePriceBook).mockReturnValue(book([]));
    await renderScreen();
    expect(screen.getByTestId('wallet-running-low-empty')).toBeOnTheScreen();

    jest
      .mocked(usePriceBook)
      .mockReturnValue({ isError: true, error: new Error('disk'), refetch: jest.fn() } as never);
    await screen.unmount();
    await renderScreen();
    expect(screen.getByTestId('wallet-running-low-error')).toBeOnTheScreen();
  });
});
