import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MoneySearch } from './index';
import { useBusinesses } from '../../data/business-queries';
import { shareCsv } from '../../data/csv-file';
import { useActiveView, useCategories, useEntries, useItems, useSetView } from '../../data/queries';
import { business, category, entry, loaded, metrics } from '../test-data';

jest.mock('../../data/queries');
jest.mock('../../data/business-queries');
jest.mock('../../data/csv-file', () => ({ shareCsv: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-11-02' }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(shareCsv).mockResolvedValue(undefined);
  jest.mocked(useEntries).mockReturnValue(
    loaded([
      entry('a'),
      entry('b', {
        kind: 'income',
        categoryId: 'pay',
        amountMinor: 50000,
        amountRsdMinor: 50000,
      }),
      entry('c', { date: '2026-10-05' }),
      entry('f', { space: 'business', businessId: 'b1', categoryId: 'fuel' }),
    ]),
  );
  jest.mocked(useItems).mockReturnValue(loaded([]));
  jest
    .mocked(useCategories)
    .mockReturnValue(
      loaded([
        category('food', { name: 'Food' }),
        category('pay', { name: 'Salary', kind: 'income' }),
        category('fuel', { name: 'Fuel', space: 'business' }),
      ]),
    );
  jest.mocked(useActiveView).mockReturnValue(loaded('private'));
  jest.mocked(useBusinesses).mockReturnValue(loaded([business('b1', { name: 'Shop' })]));
  jest.mocked(useSetView).mockReturnValue({ mutate: jest.fn() } as never);
});

const screenOf = (props: Parameters<typeof MoneySearch>[0] = {}) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <MoneySearch {...props} />
  </SafeAreaProvider>
);

it('tells money in from money out and adds both up (F19)', async () => {
  await render(screenOf());
  expect(screen.getByTestId('money-search-result-a')).toHaveTextContent(/−100 RSD/);
  expect(screen.getByTestId('money-search-result-b')).toHaveTextContent(/\+500 RSD/);
  expect(screen.getByTestId('money-search-totals')).toHaveTextContent(
    'Spent 200 RSD · Income 500 RSD',
  );
});

it('starts from the category and month it was opened with', async () => {
  await render(screenOf({ category: 'food', month: '2026-10' }));
  expect(screen.getByTestId('money-search-count')).toHaveTextContent('1 entry');
  expect(screen.getByTestId('money-search-result-c')).toBeOnTheScreen();
  expect(screen.getByTestId('money-search-dates-last-month')).toBeChecked();
});

it('drops a category the other view does not have instead of hiding everything (F25)', async () => {
  const view = await render(screenOf({ category: 'food' }));
  expect(screen.getByTestId('money-search-count')).toHaveTextContent('2 entries');
  jest.mocked(useActiveView).mockReturnValue(loaded('b1'));
  await view.rerender(screenOf({ category: 'food' }));
  expect(screen.getByTestId('money-search-result-f')).toBeOnTheScreen();
  expect(screen.queryByTestId('money-search-clear')).not.toBeOnTheScreen();
});

it('exports for Serbian Excel or in the standard format (F24)', async () => {
  await render(screenOf());
  const user = userEvent.setup();
  await user.press(screen.getByTestId('money-search-export'));
  await waitFor(() => expect(shareCsv).toHaveBeenCalledTimes(1));
  expect(jest.mocked(shareCsv).mock.calls[0]?.[0]).toContain('date;owner;kind');
  await user.press(screen.getByTestId('money-search-csv-standard'));
  await user.press(screen.getByTestId('money-search-export'));
  await waitFor(() => expect(shareCsv).toHaveBeenCalledTimes(2));
  expect(jest.mocked(shareCsv).mock.calls[1]?.[0]).toContain('date,owner,kind');
});

it('renders a long history piece by piece, not all at once (C6)', async () => {
  jest
    .mocked(useEntries)
    .mockReturnValue(loaded(Array.from({ length: 500 }, (_, i) => entry(`n${i}`))));
  await render(screenOf());
  expect(screen.getByTestId('money-search-count')).toHaveTextContent('500 entries');
  expect(screen.getAllByTestId(/^money-search-result-/).length).toBeLessThan(60);
});
