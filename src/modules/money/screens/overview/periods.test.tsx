import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MoneyOverview } from './index';
import { useBusinesses } from '../../data/business-queries';
import { useActiveView, useCategories, useEntries, useItems, useSetView } from '../../data/queries';
import { category, entry, loaded, metrics } from '../test-data';

jest.mock('../../data/queries');
jest.mock('../../data/business-queries');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-11-02' }));

const show = async (entries: unknown[], startMonth?: string) => {
  jest.clearAllMocks();
  jest.mocked(useEntries).mockReturnValue(loaded(entries));
  jest.mocked(useItems).mockReturnValue(loaded([]));
  jest.mocked(useCategories).mockReturnValue(loaded([category('food', { name: 'Food' })]));
  jest.mocked(useActiveView).mockReturnValue(loaded('private'));
  jest.mocked(useBusinesses).mockReturnValue(loaded([]));
  jest.mocked(useSetView).mockReturnValue({ mutate: jest.fn() } as never);
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <MoneyOverview startMonth={startMonth} />
    </SafeAreaProvider>,
  );
  return userEvent.setup();
};

it('steps on to this year from a later month of last year (F15)', async () => {
  const user = await show([entry('a')], '2025-12');
  await user.press(screen.getByTestId('money-overview-mode-year'));
  expect(screen.getByTestId('money-overview-label')).toHaveTextContent('2025');
  await user.press(screen.getByTestId('money-overview-next'));
  expect(screen.getByTestId('money-overview-label')).toHaveTextContent('2026');
  expect(screen.getByTestId('money-overview-next')).toBeDisabled();
});

it('opens a biggest expense, which shows its shop and day (F15)', async () => {
  const user = await show([entry('a', { note: 'Maxi' })]);
  const biggest = screen.getByTestId('money-overview-biggest-a');
  expect(biggest).toHaveTextContent(/02\.11\.2026 · Maxi/);
  await user.press(biggest);
  expect(router.push).toHaveBeenCalledWith({ pathname: '/money/entry', params: { id: 'a' } });
});

it('opens the entries of a category in Search', async () => {
  const user = await show([entry('a')]);
  await user.press(screen.getByTestId('money-overview-category-food'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/money/search',
    params: { category: 'food', month: '2026-11' },
  });
});

it('compares with last month and says where the month is heading (F21)', async () => {
  await show([
    entry('a', { amountRsdMinor: 15000 }),
    entry('b', { amountRsdMinor: 10000, date: '2026-10-01' }),
    entry('c', { amountRsdMinor: 20000, date: '2026-10-20' }),
  ]);
  const text = screen.getByTestId('money-overview-comparison');
  expect(text).toHaveTextContent(/50% more than October 2026 by this day \(100 RSD\)/);
  expect(text).toHaveTextContent(/About 350 RSD by the end of the month/);
});

it('lists the months of a year as numbers, and opens one (F16)', async () => {
  const user = await show([entry('a', { date: '2026-03-10' })]);
  await user.press(screen.getByTestId('money-overview-mode-year'));
  const march = screen.getByTestId('money-overview-month-2026-03');
  expect(march).toHaveTextContent(/March 2026.*−100 RSD/);
  await user.press(march);
  expect(screen.getByTestId('money-overview-label')).toHaveTextContent('March 2026');
});
