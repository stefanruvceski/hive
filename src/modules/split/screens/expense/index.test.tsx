import { render, screen, userEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SplitExpense } from './index';
import { useDeleteExpense, useSaveExpense, useSplitState } from '../../data/queries';
import { expense, group, loaded, metrics, mutation, pending, state } from '../test-data';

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
  jest.mocked(useSaveExpense).mockReturnValue(mutation(save));
  jest.mocked(useDeleteExpense).mockReturnValue(mutation());
});

const renderScreen = (props: { groupId?: string; id?: string } = { groupId: 'g1' }) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SplitExpense {...props} />
    </SafeAreaProvider>,
  );

describe('SplitExpense', () => {
  it('saves an equal split paid by me', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen();
    const user = userEvent.setup();

    await user.type(screen.getByTestId('split-expense-what'), 'Groceries');
    await user.type(screen.getByTestId('split-expense-amount'), '1200');
    expect(screen.getByTestId('split-expense-preview-ana')).toHaveTextContent('600 RSD');
    await user.press(screen.getByTestId('split-expense-save'));

    expect(save).toHaveBeenCalledWith(
      {
        id: null,
        groupId: 'g1',
        title: 'Groceries',
        amount: 120_000,
        currency: 'RSD',
        rate: 1,
        date: '2026-12-20',
        category: 'General',
        method: 'equal',
        paidBy: { me: 120_000 },
        values: { me: 1, ana: 1 },
        items: [],
        note: '',
      },
      expect.anything(),
    );
  });

  it('splits by percent and blocks totals that are not 100', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen();
    const user = userEvent.setup();

    await user.type(screen.getByTestId('split-expense-what'), 'Rent');
    await user.type(screen.getByTestId('split-expense-amount'), '1000');
    await user.press(screen.getByTestId('split-expense-method-percent'));
    await user.type(screen.getByTestId('split-expense-value-me'), '60');
    await user.type(screen.getByTestId('split-expense-value-ana'), '30');
    await user.press(screen.getByTestId('split-expense-save'));

    expect(screen.getByTestId('split-expense-error')).toHaveTextContent(
      'The percentages add up to 90, not 100.',
    );
    expect(save).not.toHaveBeenCalled();

    await user.clear(screen.getByTestId('split-expense-value-ana'));
    await user.type(screen.getByTestId('split-expense-value-ana'), '40');
    expect(screen.getByTestId('split-expense-preview-me')).toHaveTextContent('600 RSD');
    await user.press(screen.getByTestId('split-expense-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'percent', values: { me: 60, ana: 40 } }),
      expect.anything(),
    );
  });

  it('records several payers', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen();
    const user = userEvent.setup();

    await user.type(screen.getByTestId('split-expense-what'), 'Tickets');
    await user.type(screen.getByTestId('split-expense-amount'), '100');
    await user.press(screen.getByTestId('split-expense-several'));
    await user.type(screen.getByTestId('split-expense-paid-me'), '70');
    await user.type(screen.getByTestId('split-expense-paid-ana'), '30');
    await user.press(screen.getByTestId('split-expense-save'));

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ paidBy: { me: 7000, ana: 3000 } }),
      expect.anything(),
    );
  });

  it('splits by item with the tip shared in proportion', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen();
    const user = userEvent.setup();

    await user.type(screen.getByTestId('split-expense-what'), 'Dinner');
    await user.type(screen.getByTestId('split-expense-amount'), '110');
    await user.press(screen.getByTestId('split-expense-method-items'));
    await user.press(screen.getByTestId('split-item-add'));
    await user.type(screen.getByTestId('split-item-0-amount'), '100');
    await user.press(screen.getByTestId('split-item-0-person-me'));

    // Ana had the whole 100; the 10 tip follows her.
    expect(screen.getByTestId('split-expense-preview-ana')).toHaveTextContent('110 RSD');
  });

  it('starts from the group default split', async () => {
    jest.mocked(useSplitState).mockReturnValue(
      loaded(
        state({
          groups: [group('g1', { defaultMethod: 'percent', defaultValues: '{"me":60,"ana":40}' })],
        }),
      ),
    );
    await renderScreen();

    expect(screen.getByTestId('split-expense-value-me')).toHaveDisplayValue('60');
    expect(screen.getByTestId('split-expense-value-ana')).toHaveDisplayValue('40');
  });

  it('edits an existing expense', async () => {
    jest
      .mocked(useSplitState)
      .mockReturnValue(
        loaded(state({ expenses: [expense('e1', { title: 'Taxi', amount: 2500 })] })),
      );
    await renderScreen({ id: 'e1' });

    expect(screen.getByTestId('split-expense-what')).toHaveDisplayValue('Taxi');
    expect(screen.getByTestId('split-expense-amount')).toHaveDisplayValue('25');
    expect(screen.getByTestId('split-expense-delete')).toBeOnTheScreen();
  });

  it('waits for the data', async () => {
    jest.mocked(useSplitState).mockReturnValue(pending());
    await renderScreen();

    expect(screen.getByTestId('split-expense-loading')).toBeOnTheScreen();
  });
});
