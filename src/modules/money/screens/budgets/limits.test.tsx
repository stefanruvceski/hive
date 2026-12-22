import { render, screen, userEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MoneyBudgets } from './index';
import { useBudgets, useSetBudget } from '../../data/budget-queries';
import { useBusinesses } from '../../data/business-queries';
import { useActiveView, useCategories, useEntries, useItems, useSetView } from '../../data/queries';
import { business, category, entry, loaded, metrics } from '../test-data';

jest.mock('../../data/queries');
jest.mock('../../data/business-queries');
jest.mock('../../data/budget-queries');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-11-02' }));

const setBudget = jest.fn();
const show = async (view: string, entries: unknown[], limitMinor = 10000) => {
  jest.clearAllMocks();
  jest.mocked(useEntries).mockReturnValue(loaded(entries));
  jest.mocked(useItems).mockReturnValue(loaded([]));
  jest
    .mocked(useCategories)
    .mockReturnValue(loaded([category('food'), category('fuel', { space: 'business' })]));
  jest.mocked(useBudgets).mockReturnValue(
    loaded([
      { categoryId: 'food', fromMonth: '2026-01', limitMinor },
      { categoryId: 'fuel', fromMonth: '2026-01', limitMinor },
    ]),
  );
  jest.mocked(useActiveView).mockReturnValue(loaded(view));
  jest.mocked(useBusinesses).mockReturnValue(loaded([business('b1'), business('b2')]));
  jest.mocked(useSetView).mockReturnValue({ mutate: jest.fn() } as never);
  jest.mocked(useSetBudget).mockReturnValue({ mutate: setBudget } as never);
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <MoneyBudgets />
    </SafeAreaProvider>,
  );
  return userEvent.setup();
};

it('says why a limit was not taken and keeps what was typed (F18)', async () => {
  const user = await show('private', []);
  const field = screen.getByTestId('money-budget-input-food');
  // Typing ends the editing too, as leaving the field does.
  await user.type(field, '2a');
  expect(screen.getByTestId('money-budget-input-food-error')).toBeOnTheScreen();
  expect(field.props.value).toBe('1002a');
  expect(setBudget).not.toHaveBeenCalled();
});

it('measures a business budget over all businesses, and says so (F17)', async () => {
  const fuel = { space: 'business', categoryId: 'fuel' } as const;
  await show('b1', [
    entry('a', { ...fuel, businessId: 'b1', amountRsdMinor: 4000 }),
    entry('b', { ...fuel, businessId: 'b2', amountRsdMinor: 5000 }),
  ]);
  expect(screen.getByTestId('money-budget-status-fuel')).toHaveTextContent(
    '90 RSD of 100 RSD · 10 RSD left',
  );
  expect(screen.getByTestId('money-budgets-note')).toHaveTextContent(/share these limits/);
});

it('shows a month that is over without letting its limits change', async () => {
  const user = await show('private', [entry('a', { date: '2026-10-05', amountRsdMinor: 11000 })]);
  await user.press(screen.getByTestId('money-budgets-month-prev'));
  expect(screen.getByTestId('money-budget-status-food')).toHaveTextContent(/10 RSD over/);
  expect(screen.queryByTestId('money-budget-input-food')).not.toBeOnTheScreen();
});
