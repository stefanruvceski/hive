import { render, screen, userEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type SettleParams, SplitSettle } from './index';
import { useDeletePayment, useSavePayment, useSplitState } from '../../data/queries';
import { loaded, metrics, mutation, payment, state } from '../test-data';

jest.mock('../../data/queries');
jest.mock('expo-router', () => ({
  // The unsaved-changes guard (useConfirmDiscard) has its own test.
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(),
  router: { push: jest.fn(), back: jest.fn() },
}));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-20' }));

const save = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useSavePayment).mockReturnValue(mutation(save));
  jest.mocked(useDeletePayment).mockReturnValue(mutation());
});

const renderScreen = (params: SettleParams) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SplitSettle {...params} />
    </SafeAreaProvider>,
  );

describe('SplitSettle', () => {
  it('fills in the debt and records the payment', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen({ groupId: 'g1', fromId: 'ana', toId: 'me', amount: '40000' });

    expect(screen.getByTestId('split-settle-amount')).toHaveDisplayValue('400.00');
    await userEvent.setup().press(screen.getByTestId('split-settle-save'));

    expect(save).toHaveBeenCalledWith(
      {
        id: null,
        groupId: 'g1',
        fromId: 'ana',
        toId: 'me',
        amount: 40_000,
        date: '2026-12-20',
        note: '',
      },
      expect.anything(),
    );
  });

  it('refuses a payment to oneself', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen({ groupId: 'g1', fromId: 'me', toId: 'me', amount: '100' });
    await userEvent.setup().press(screen.getByTestId('split-settle-save'));

    expect(screen.getByTestId('split-settle-error')).toHaveTextContent(
      'Pick two different people.',
    );
    expect(save).not.toHaveBeenCalled();
  });

  it('edits a recorded payment', async () => {
    jest
      .mocked(useSplitState)
      .mockReturnValue(loaded(state({ payments: [payment('p1', { note: 'Cash' })] })));
    await renderScreen({ id: 'p1' });

    expect(screen.getByTestId('split-settle-note')).toHaveDisplayValue('Cash');
    expect(screen.getByTestId('split-settle-delete')).toBeOnTheScreen();
  });
});
