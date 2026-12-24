import { render, screen, userEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type SettleParams, SplitSettle } from './index';
import { useDeletePayment, useSavePayment, useSplitState } from '../../data/queries';
import { expense, loaded, metrics, mutation, payment, state } from '../test-data';

jest.mock('../../data/queries');
jest.mock('expo-router', () => ({
  // The unsaved-changes guard (useConfirmDiscard) has its own test.
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(() => () => undefined),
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

    expect(screen.getByTestId('split-settle-amount')).toHaveDisplayValue('400');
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

describe('SplitSettle, edge cases', () => {
  it('says so when the payment no longer exists', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen({ id: 'gone' });
    expect(screen.getByTestId('split-settle-payment-missing')).toBeOnTheScreen();
    expect(screen.queryByTestId('split-settle-save')).not.toBeOnTheScreen();
  });

  it('warns when the payment is more than the payer owes, but still allows it', async () => {
    // Dinner 1,000.00 paid by me, split with Ana: she owes 500.00.
    jest.mocked(useSplitState).mockReturnValue(loaded(state({ expenses: [expense('e1')] })));
    await renderScreen({ groupId: 'g1', fromId: 'ana', toId: 'me', amount: '40000' });
    const user = userEvent.setup();

    expect(screen.queryByTestId('split-settle-overpay')).not.toBeOnTheScreen();
    await user.clear(screen.getByTestId('split-settle-amount'));
    await user.type(screen.getByTestId('split-settle-amount'), '600');
    expect(screen.getByTestId('split-settle-overpay')).toHaveTextContent(/owes You/);
    await user.press(screen.getByTestId('split-settle-save'));
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('does not count the payment being edited against itself', async () => {
    jest.mocked(useSplitState).mockReturnValue(
      loaded(
        state({
          expenses: [expense('e1')],
          payments: [payment('p1', { amountMinor: 50_000 })],
        }),
      ),
    );
    await renderScreen({ id: 'p1' });
    expect(screen.queryByTestId('split-settle-overpay')).not.toBeOnTheScreen();
  });

  it('saves once on a quick second tap, and again after a failure', async () => {
    let fail: ((e: Error) => void) | undefined;
    save.mockImplementation((_p: unknown, o: { onError: (e: Error) => void }) => {
      fail = o.onError;
    });
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen({ groupId: 'g1', fromId: 'ana', toId: 'me', amount: '100' });
    const user = userEvent.setup();

    await user.press(screen.getByTestId('split-settle-save'));
    await user.press(screen.getByTestId('split-settle-save'));
    expect(save).toHaveBeenCalledTimes(1);
    fail?.(new Error('disk'));
    expect(await screen.findByTestId('split-settle-error')).toBeOnTheScreen();
    await user.press(screen.getByTestId('split-settle-save'));
    expect(save).toHaveBeenCalledTimes(2);
  });
});
