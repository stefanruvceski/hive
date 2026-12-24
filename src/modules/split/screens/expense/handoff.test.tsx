// An expense that comes from another app, or goes to one (H15).
import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { handedOver, handOver } from '@/utils/expense-draft';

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
  jest.mocked(useRestoreExpense).mockReturnValue(mutation());
});

const show = async (data: ReturnType<typeof state>, props: { id?: string; from?: string }) => {
  jest.mocked(useSplitState).mockReturnValue(loaded(data));
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SplitExpense {...props} />
    </SafeAreaProvider>,
  );
  return userEvent.setup();
};
const receipt = {
  title: 'Lidl',
  date: '2026-12-18',
  amountMinor: 50_000,
  currency: 'RSD',
  items: [
    { name: 'Milk', amountMinor: 20_000 },
    { name: 'Wine', amountMinor: 30_000 },
  ],
};

it('starts from a receipt, split by item among everyone', async () => {
  const user = await show(state(), { from: handOver(receipt) });
  // The wine was only mine.
  await user.press(screen.getByTestId('split-item-1-person-ana'));
  await user.press(screen.getByTestId('split-expense-save'));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      id: null,
      title: 'Lidl',
      date: '2026-12-18',
      amount: 50_000,
      currency: 'RSD',
      method: 'items',
      items: [
        { name: 'Milk', amount: 20_000, people: ['me', 'ana'] },
        { name: 'Wine', amount: 30_000, people: ['me'] },
      ],
    }),
    expect.anything(),
  );
});

it('starts with the group’s own split when the receipt has no usable items', async () => {
  const user = await show(state(), { from: handOver({ ...receipt, items: [] }) });
  await user.press(screen.getByTestId('split-expense-save'));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({ title: 'Lidl', amount: 50_000, method: 'equal' }),
    expect.anything(),
  );
});

it('keeps the receipt’s currency in a group with another one, at the rate used last', async () => {
  const trip = group('g1', { currency: 'EUR' });
  const before = expense('e1', { currency: 'RSD', rate: 0.0085 });
  await show(state({ groups: [trip], expenses: [before] }), { from: handOver(receipt) });
  expect(screen.getByTestId('split-expense-rate')).toHaveDisplayValue('0,0085');
});

it('hands the user’s share, not the whole amount, to Money', async () => {
  const user = await show(state({ expenses: [expense('e1', { amount: 100_000 })] }), { id: 'e1' });
  await user.press(screen.getByTestId('split-expense-to-money'));
  const [href] = jest.mocked(router.push).mock.calls[0] ?? [];
  expect(href).toMatchObject({ pathname: '/money/entry' });
  const { from } = (href as unknown as { params: { from: string } }).params;
  expect(handedOver(from)).toMatchObject({
    title: 'Dinner',
    date: '2026-12-10',
    amountMinor: 50_000,
    currency: 'RSD',
  });
});

it('offers nothing for Money when the user has no share', async () => {
  const theirs = expense('e1', { values: { ana: 1 } });
  await show(state({ expenses: [theirs] }), { id: 'e1' });
  expect(screen.queryByTestId('split-expense-to-money')).not.toBeOnTheScreen();
});
