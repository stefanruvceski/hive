import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SplitHome } from './index';
import { useAddPartner, useSplitState } from '../../data/queries';
import { expense, group, loaded, metrics, mutation, state } from '../test-data';

jest.mock('../../data/queries');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

beforeEach(() => jest.mocked(useAddPartner).mockReturnValue(mutation()));

const show = (data: ReturnType<typeof state>) => {
  jest.mocked(useSplitState).mockReturnValue(loaded(data));
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SplitHome />
    </SafeAreaProvider>,
  );
};

it('says which way each amount goes when one person owes and is owed', async () => {
  await show(
    state({
      groups: [group('g1'), group('g2', { name: 'Trip', currency: 'EUR' })],
      expenses: [
        expense('e1'),
        expense('e2', { groupId: 'g2', amount: 4000, currency: 'EUR', paidBy: { ana: 4000 } }),
      ],
    }),
  );
  const row = screen.getByTestId('split-person-ana');
  expect(row).toHaveTextContent(/owes you 500 RSD/);
  expect(row).toHaveTextContent(/you owe 20 EUR|you owe 20,00 EUR/);
});

it('leaves an archived group out of totals and people alike, but shows what is open in it', async () => {
  await show(
    state({
      groups: [group('g1'), group('g2', { name: 'Old', archivedAt: '2026-12-01' })],
      expenses: [expense('e1', { groupId: 'g2' })],
    }),
  );
  expect(screen.getByTestId('split-owed')).toHaveTextContent('You are owed0');
  expect(screen.getByTestId('split-person-ana')).toHaveTextContent(/Settled/);
  expect(screen.getByTestId('split-group-g2')).toHaveTextContent(/not in your totals/);
  expect(screen.getByTestId('split-group-g2')).toHaveTextContent(/500 RSD/);
});

it('offers no new expense when every group is archived', async () => {
  await show(state({ groups: [group('g1', { archivedAt: '2026-12-01' })] }));
  expect(screen.queryByTestId('split-add-expense')).not.toBeOnTheScreen();
  expect(screen.getByTestId('split-add-group')).toBeOnTheScreen();
});
