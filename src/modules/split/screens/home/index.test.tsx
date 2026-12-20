import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SplitHome } from './index';
import { useAddPartner, useSplitState } from '../../data/queries';
import { expense, failed, group, loaded, metrics, mutation, state } from '../test-data';

// The database boundary: the module's query hooks (09 §5). Domain logic is tested without mocks.
jest.mock('../../data/queries');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

const add = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useAddPartner).mockReturnValue(mutation(add));
});

const renderScreen = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SplitHome />
    </SafeAreaProvider>,
  );

describe('SplitHome', () => {
  it('asks who you share with on first run and creates the pair', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state({ me: null, groups: [] })));
    await renderScreen();
    const user = userEvent.setup();

    expect(screen.getByTestId('split-first-run')).toBeOnTheScreen();
    await user.type(screen.getByTestId('split-first-name'), 'Ana');
    await user.press(screen.getByTestId('split-first-currency-EUR'));
    await user.press(screen.getByTestId('split-first-start'));

    expect(add).toHaveBeenCalledWith({ name: 'Ana', currency: 'EUR' }, expect.anything());
  });

  it('needs a name before starting', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state({ groups: [] })));
    await renderScreen();
    await userEvent.setup().press(screen.getByTestId('split-first-start'));

    expect(screen.getByTestId('split-first-error')).toHaveTextContent('Enter their name.');
    expect(add).not.toHaveBeenCalled();
  });

  it('shows what I am owed, my groups and people', async () => {
    jest
      .mocked(useSplitState)
      .mockReturnValue(loaded(state({ expenses: [expense('e1', { amount: 100_000 })] })));
    await renderScreen();

    expect(screen.getByTestId('split-owed')).toHaveTextContent(/500 RSD/);
    expect(screen.getByTestId('split-owe')).toHaveTextContent(/0/);
    expect(screen.getByTestId('split-group-g1')).toHaveTextContent(/you are owed/);
    expect(screen.getByTestId('split-person-ana')).toHaveTextContent(/owes you/);

    await userEvent.setup().press(screen.getByTestId('split-group-g1'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/split/group', params: { id: 'g1' } });
  });

  it('counts archived groups apart', async () => {
    jest
      .mocked(useSplitState)
      .mockReturnValue(
        loaded(state({ groups: [group('g1'), group('g2', { archivedAt: '2026-12-01' })] })),
      );
    await renderScreen();

    expect(screen.getByTestId('split-archived')).toHaveTextContent('1 archived group');
  });

  it('opens an archived group', async () => {
    jest
      .mocked(useSplitState)
      .mockReturnValue(loaded(state({ groups: [group('g2', { archivedAt: '2026-12-01' })] })));
    await renderScreen();

    await userEvent.setup().press(screen.getByTestId('split-group-g2'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/split/group', params: { id: 'g2' } });
  });

  it('shows a retryable error with friendly copy', async () => {
    jest.mocked(useSplitState).mockReturnValue(failed());
    await renderScreen();

    expect(screen.getByTestId('split-error')).toBeOnTheScreen();
    expect(screen.queryByText(/boom/)).not.toBeOnTheScreen();
  });
});
