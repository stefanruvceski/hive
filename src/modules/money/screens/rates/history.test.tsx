import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MoneyRates } from './index';
import { useDeleteRate, useRates, useSaveRate } from '../../data/queries';
import { MoneyRate } from '../rate';
import { loaded, metrics } from '../test-data';

jest.mock('../../data/queries');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-11-02' }));

const save = jest.fn();
const remove = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useSaveRate).mockReturnValue({ mutate: save } as never);
  jest.mocked(useDeleteRate).mockReturnValue({ mutate: remove } as never);
});
const show = async (element: ReactElement) => {
  await render(<SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>);
  return userEvent.setup();
};
const edit = { currency: 'EUR', date: '2026-10-20', rate: 117.2 };

it('lists the earlier rates of a currency, each open for editing (F25)', async () => {
  jest.mocked(useRates).mockReturnValue(
    loaded([
      { currency: 'EUR', date: '2026-10-01', rate: 117, source: 'nbs' },
      { currency: 'EUR', date: '2026-10-20', rate: 117.2, source: 'manual' },
      { currency: 'USD', date: '2026-10-02', rate: 100, source: 'manual' },
    ]),
  );
  const user = await show(<MoneyRates />);
  expect(screen.getByTestId('money-rate-EUR-2026-10-01')).toHaveTextContent(
    /01\.10\.2026.*117 RSD · NBS/,
  );
  await user.press(screen.getByTestId('money-rate-EUR-2026-10-01'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/money/rate',
    params: { currency: 'EUR', date: '2026-10-01', rate: '117' },
  });
  await user.press(screen.getByTestId('money-rates-history-USD'));
  expect(screen.getByTestId('money-rate-USD-2026-10-02')).toBeOnTheScreen();
});

it('deletes a rate after a confirmation (F25)', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const user = await show(<MoneyRate edit={edit} />);
  await user.press(screen.getByTestId('money-rate-delete'));
  alert.mock.calls[0]?.[2]?.find((button) => button.style === 'destructive')?.onPress?.();
  expect(remove).toHaveBeenCalledWith({ currency: 'EUR', date: '2026-10-20' }, expect.anything());
  alert.mockRestore();
});

it('leaves no copy behind when a rate moves to another currency', async () => {
  const user = await show(<MoneyRate edit={edit} />);
  await user.press(screen.getByTestId('money-rate-currency-USD'));
  await user.press(screen.getByTestId('money-rate-save'));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      currency: 'USD',
      replaces: { currency: 'EUR', date: '2026-10-20' },
    }),
    expect.anything(),
  );
});
