import { act, render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { hideSnackbar, SnackbarHost } from '@/components/ui/snackbar';

import { SplitExpense } from './index';
import {
  useDeleteExpense,
  useRestoreExpense,
  useSaveExpense,
  useSplitState,
} from '../../data/queries';
import { expense, group, loaded, metrics, mutation, state } from '../test-data';

jest.mock('../../data/queries');
jest.mock('expo-router', () => ({
  // The unsaved-changes guard (useConfirmDiscard) has its own test.
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(() => () => undefined),
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn() },
}));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-20' }));

const save = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useSaveExpense).mockReturnValue(mutation(save));
  jest.mocked(useDeleteExpense).mockReturnValue(mutation());
});
afterEach(() => act(() => hideSnackbar()));

const ui = (props: { groupId?: string; id?: string }) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <SplitExpense {...props} />
    <SnackbarHost />
  </SafeAreaProvider>
);
const show = (data: ReturnType<typeof state>, props: { groupId?: string; id?: string } = {}) => {
  jest.mocked(useSplitState).mockReturnValue(loaded(data));
  return render(ui(props));
};

const pair = group('g1');
const trip = group('g2', { name: 'Trip', currency: 'EUR', members: ['me', 'bo'] });

describe('SplitExpense, which group', () => {
  it('stays in the archived group it was opened from, and says which', async () => {
    const archived = group('g9', { name: 'Old flat', archivedAt: '2026-12-01' });
    await show(state({ groups: [pair, archived] }), { groupId: 'g9' });

    expect(screen.getByTestId('split-expense-group-g9')).toBeChecked();
    const user = userEvent.setup();
    await user.type(screen.getByTestId('split-expense-what'), 'Bill');
    await user.type(screen.getByTestId('split-expense-amount'), '10');
    await user.press(screen.getByTestId('split-expense-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: 'g9' }),
      expect.anything(),
    );
  });

  it('never falls back to another group when the asked one is gone', async () => {
    await show(state(), { groupId: 'gone' });
    expect(screen.getByTestId('split-expense-group-missing')).toBeOnTheScreen();
    expect(screen.queryByTestId('split-expense-save')).not.toBeOnTheScreen();
  });

  it('names the only group', async () => {
    await show(state(), { groupId: 'g1' });
    expect(screen.getByTestId('split-expense-group-name')).toHaveTextContent('You & Ana');
  });

  it('starts in the group used last', async () => {
    await show(
      state({
        groups: [pair, trip],
        expenses: [
          expense('e1', { createdAt: '2026-12-01T10:00:00.000Z' }),
          expense('e2', { groupId: 'g2', createdAt: '2026-12-02T10:00:00.000Z' }),
        ],
      }),
    );
    expect(screen.getByTestId('split-expense-group-g2')).toBeChecked();
  });

  it('gives items to the new group’s people when the group changes', async () => {
    await show(state({ groups: [pair, trip] }), { groupId: 'g1' });
    const user = userEvent.setup();
    await user.type(screen.getByTestId('split-expense-what'), 'Lunch');
    await user.type(screen.getByTestId('split-expense-amount'), '10');
    await user.press(screen.getByTestId('split-expense-method-items'));
    await user.press(screen.getByTestId('split-item-add'));
    await user.type(screen.getByTestId('split-item-0-amount'), '10');
    await user.press(screen.getByTestId('split-expense-group-g2'));
    await user.press(screen.getByTestId('split-expense-save'));

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        groupId: 'g2',
        currency: 'EUR',
        items: [{ name: 'Item', amount: 1000, people: ['me', 'bo'] }],
      }),
      expect.anything(),
    );
  });

  it('applies the default split of the group it is switched to', async () => {
    const sharing = {
      ...trip,
      defaultMethod: 'percent' as const,
      defaultValues: '{"me":70,"bo":30}',
    };
    await show(state({ groups: [pair, sharing] }), { groupId: 'g1' });
    await userEvent.setup().press(screen.getByTestId('split-expense-group-g2'));

    expect(screen.getByTestId('split-expense-value-me')).toHaveDisplayValue('70');
    expect(screen.getByTestId('split-expense-value-bo')).toHaveDisplayValue('30');
  });
});

describe('SplitExpense, the split', () => {
  it('refuses an equal split with nobody ticked', async () => {
    await show(state(), { groupId: 'g1' });
    const user = userEvent.setup();
    await user.type(screen.getByTestId('split-expense-what'), 'Taxi');
    await user.type(screen.getByTestId('split-expense-amount'), '10');
    await user.press(screen.getByTestId('split-expense-share-me'));
    await user.press(screen.getByTestId('split-expense-share-ana'));
    await user.press(screen.getByTestId('split-expense-save'));

    expect(screen.getByTestId('split-expense-error')).toHaveTextContent('Pick who shares it.');
    expect(save).not.toHaveBeenCalled();
  });

  it('refuses an adjustment that makes someone’s part negative', async () => {
    await show(state(), { groupId: 'g1' });
    const user = userEvent.setup();
    await user.type(screen.getByTestId('split-expense-what'), 'Taxi');
    await user.type(screen.getByTestId('split-expense-amount'), '10');
    await user.press(screen.getByTestId('split-expense-method-adjust'));
    await user.type(screen.getByTestId('split-expense-value-ana'), '-50');
    await user.press(screen.getByTestId('split-expense-save'));

    expect(screen.getByTestId('split-expense-error')).toHaveTextContent(/more than that person/);
    expect(save).not.toHaveBeenCalled();
  });

  it('says how much is left to assign, and keeps each method’s own numbers', async () => {
    await show(state(), { groupId: 'g1' });
    const user = userEvent.setup();
    await user.type(screen.getByTestId('split-expense-amount'), '100');
    await user.press(screen.getByTestId('split-expense-method-exact'));
    await user.type(screen.getByTestId('split-expense-value-me'), '60');
    expect(screen.getByTestId('split-expense-left')).toHaveTextContent('40 RSD left to assign');
    await user.type(screen.getByTestId('split-expense-value-ana'), '50');
    expect(screen.getByTestId('split-expense-left')).toHaveTextContent('10 RSD too much');

    await user.press(screen.getByTestId('split-expense-method-percent'));
    expect(screen.getByTestId('split-expense-value-me')).toHaveDisplayValue('');
    await user.press(screen.getByTestId('split-expense-method-exact'));
    expect(screen.getByTestId('split-expense-value-me')).toHaveDisplayValue('60');
  });

  it('fills the amount from the items', async () => {
    await show(state(), { groupId: 'g1' });
    const user = userEvent.setup();
    await user.press(screen.getByTestId('split-expense-method-items'));
    await user.press(screen.getByTestId('split-item-add'));
    await user.type(screen.getByTestId('split-item-0-amount'), '350');
    await user.press(screen.getByTestId('split-expense-use-items'));
    expect(screen.getByTestId('split-expense-amount')).toHaveDisplayValue('350');
    expect(screen.queryByTestId('split-expense-use-items')).not.toBeOnTheScreen();
  });

  it('points out a member the default split has no part for', async () => {
    const grown = group('g1', {
      members: ['me', 'ana', 'bo'],
      defaultMethod: 'percent',
      defaultValues: '{"me":60,"ana":40}',
    });
    await show(state({ groups: [grown] }), { groupId: 'g1' });
    expect(screen.getByTestId('split-expense-default-missing')).toHaveTextContent(/^Bo joined/);
  });

  it('shows someone no longer in the group on an old expense, and lets them be taken off', async () => {
    const old = expense('e1', { values: { me: 1, ana: 1, bo: 1 } });
    await show(state({ expenses: [old] }), { id: 'e1' });
    const user = userEvent.setup();
    await user.press(screen.getByTestId('split-expense-save'));
    expect(screen.getByTestId('split-expense-error')).toHaveTextContent(/not in the group/);

    await user.press(screen.getByTestId('split-expense-share-bo'));
    await user.press(screen.getByTestId('split-expense-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ values: { me: 1, ana: 1 } }),
      expect.anything(),
    );
  });
});

describe('SplitExpense, quick entry', () => {
  it('files a known name under the category it had last time', async () => {
    await show(state({ expenses: [expense('e1', { title: 'Lidl', category: 'Groceries' })] }), {
      groupId: 'g1',
    });
    const user = userEvent.setup();
    await user.type(screen.getByTestId('split-expense-what'), 'lidl');
    await user.type(screen.getByTestId('split-expense-amount'), '10');
    await user.press(screen.getByTestId('split-expense-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'Groceries' }),
      expect.anything(),
    );
  });

  it('saves an expense paid in another currency with its rate', async () => {
    await show(state(), { groupId: 'g1' });
    const user = userEvent.setup();
    await user.type(screen.getByTestId('split-expense-what'), 'Hotel');
    await user.type(screen.getByTestId('split-expense-amount'), '100');
    await user.press(screen.getByTestId('split-expense-other-currency'));
    await user.press(screen.getByTestId('split-expense-currency-EUR'));
    await user.press(screen.getByTestId('split-expense-save'));
    expect(screen.getByTestId('split-expense-error')).toHaveTextContent(
      'Enter how much 1 EUR is in RSD.',
    );

    await user.type(screen.getByTestId('split-expense-rate'), '117,2');
    expect(screen.getByTestId('split-expense-converted')).toHaveTextContent(/11.720 RSD/);
    expect(screen.getByTestId('split-expense-preview-ana-converted')).toHaveTextContent(
      '5.860 RSD',
    );
    await user.press(screen.getByTestId('split-expense-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 10_000, currency: 'EUR', rate: 117.2 }),
      expect.anything(),
    );
  });

  it('repeats an expense every month and says when the next one comes', async () => {
    await show(state(), { groupId: 'g1' });
    const user = userEvent.setup();
    await user.type(screen.getByTestId('split-expense-what'), 'Rent');
    await user.type(screen.getByTestId('split-expense-amount'), '10');
    await user.press(screen.getByTestId('split-expense-repeat-monthly'));
    expect(screen.getByTestId('split-expense-repeat-next')).toHaveTextContent(/20.*0?1.*2027/);
    await user.press(screen.getByTestId('split-expense-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ repeat: 'monthly' }),
      expect.anything(),
    );
  });

  it('opens the repeating expense from one it added', async () => {
    await show(
      state({
        expenses: [
          expense('t', { repeat: 'monthly' }),
          expense('copy', { repeatOf: 't', date: '2026-12-18' }),
        ],
      }),
      { id: 'copy' },
    );
    expect(screen.queryByTestId('split-expense-repeat-monthly')).not.toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId('split-expense-template'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/split/expense',
      params: { groupId: 'g1', id: 't' },
    });
  });
});

describe('SplitExpense, gone or deleted', () => {
  it('says so instead of showing a blank form for an expense that is gone', async () => {
    await show(state(), { groupId: 'g1', id: 'gone' });
    expect(screen.getByTestId('split-expense-missing')).toBeOnTheScreen();
    expect(screen.queryByTestId('split-expense-save')).not.toBeOnTheScreen();
  });

  it('keeps the form while it closes after a delete', async () => {
    const view = await show(state({ expenses: [expense('e1', { title: 'Taxi' })] }), { id: 'e1' });
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await view.rerender(ui({ id: 'e1' }));
    expect(screen.getByTestId('split-expense-what')).toHaveDisplayValue('Taxi');
    expect(screen.queryByTestId('split-expense-missing')).not.toBeOnTheScreen();
  });

  it('deletes at once and offers to undo it', async () => {
    const gone = expense('e1', { title: 'Taxi' });
    const remove = jest.fn((_id: string, o: { onSuccess: () => void }) => o.onSuccess());
    const mutateAsync = jest.fn(() => Promise.resolve());
    jest.mocked(useDeleteExpense).mockReturnValue(mutation(remove));
    jest.mocked(useRestoreExpense).mockReturnValue({ mutateAsync } as never);
    await show(state({ expenses: [gone] }), { id: 'e1' });
    const user = userEvent.setup();
    await user.press(screen.getByTestId('split-expense-delete'));
    expect(remove).toHaveBeenCalledWith('e1', expect.anything());
    expect(router.back).toHaveBeenCalled();

    await user.press(screen.getByText('Undo'));
    expect(mutateAsync).toHaveBeenCalledWith(gone);
  });
});
