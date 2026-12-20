import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SplitGroup } from './index';
import { useSetSimplify, useSplitState } from '../../data/queries';
import { expense, group, loaded, metrics, mutation, payment, state } from '../test-data';

jest.mock('../../data/queries');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

const setSimplify = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useSetSimplify).mockReturnValue(mutation(setSimplify));
});

const renderScreen = (id = 'g1') =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SplitGroup id={id} />
    </SafeAreaProvider>,
  );

// A trip where Ana owes Bo 20 and Bo owes me 20: simplified, Ana pays me 20.
const trip = (simplify: boolean) =>
  state({
    groups: [group('g2', { name: 'Trip', members: ['me', 'ana', 'bo'], kind: 'trip', simplify })],
    expenses: [
      expense('e1', { groupId: 'g2', amount: 2000, paidBy: { bo: 2000 }, values: { ana: 1 } }),
      expense('e2', { groupId: 'g2', amount: 2000, paidBy: { me: 2000 }, values: { bo: 1 } }),
    ],
  });

describe('SplitGroup', () => {
  it('lists debts and opens settle up with the debt filled in', async () => {
    jest.mocked(useSplitState).mockReturnValue(
      loaded(
        state({
          expenses: [expense('e1', { amount: 100_000 })],
          payments: [payment('p1', { amountMinor: 10_000 })],
        }),
      ),
    );
    await renderScreen();

    expect(screen.getByTestId('split-debt-ana-me')).toHaveTextContent('Ana → You');
    expect(screen.getByText('400 RSD')).toBeOnTheScreen();
    expect(screen.getByTestId('split-expense-e1')).toHaveTextContent(/you lent/);
    expect(screen.getByTestId('split-payment-p1')).toHaveTextContent(/Ana paid You/);

    await userEvent.setup().press(screen.getByTestId('split-settle-ana-me'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/split/settle',
      params: { groupId: 'g1', fromId: 'ana', toId: 'me', amount: '40000' },
    });
  });

  it('simplifies A → B → C into A → C and says how many transfers it saves', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(trip(true)));
    await renderScreen('g2');

    expect(screen.getByTestId('split-debt-ana-me')).toBeOnTheScreen();
    expect(screen.queryByTestId('split-debt-ana-bo')).not.toBeOnTheScreen();
    expect(screen.getByTestId('split-simplify-note')).toHaveTextContent(/1 transfer fewer/);
  });

  it('shows every pair when simplify is off, and toggles it', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(trip(false)));
    await renderScreen('g2');

    expect(screen.getByTestId('split-debt-ana-bo')).toBeOnTheScreen();
    expect(screen.getByTestId('split-debt-bo-me')).toBeOnTheScreen();

    await userEvent.setup().press(screen.getByTestId('split-simplify'));
    expect(setSimplify).toHaveBeenCalledWith({ groupId: 'g2', simplify: true });
  });

  it('invites a first expense when the group is empty', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen();

    expect(screen.getByTestId('split-group-empty')).toBeOnTheScreen();
    expect(screen.getByTestId('split-group-settled')).toHaveTextContent('Nothing added yet.');
  });

  it('says when the group no longer exists', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen('gone');

    expect(screen.getByTestId('split-group-missing')).toBeOnTheScreen();
  });
});
