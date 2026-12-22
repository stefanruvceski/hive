import { act, render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MoneyHome } from './index';
import { useBudgets } from '../../data/budget-queries';
import { useBusinesses } from '../../data/business-queries';
import {
  type Removed,
  useActiveView,
  useCategories,
  useDeleteEntry,
  useEntries,
  useItems,
  useRestoreEntries,
  useSetView,
} from '../../data/queries';
import { useReceiptSync } from '../../data/receipt-import';
import { useGenerateRecurring } from '../../data/recurring-queries';
import { category, entry, loaded, metrics } from '../test-data';

jest.mock('../../data/queries');
jest.mock('../../data/budget-queries');
jest.mock('../../data/business-queries');
jest.mock('../../data/receipt-import');
jest.mock('../../data/recurring-queries');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-11-02' }));

const remove = jest.fn();
const restore = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useCategories).mockReturnValue(loaded([category('food', { name: 'Food' })]));
  jest.mocked(useItems).mockReturnValue(loaded([]));
  jest.mocked(useBudgets).mockReturnValue(loaded([]));
  jest.mocked(useActiveView).mockReturnValue(loaded('private'));
  jest.mocked(useBusinesses).mockReturnValue(loaded([]));
  jest.mocked(useSetView).mockReturnValue({ mutate: jest.fn() } as never);
  jest.mocked(useGenerateRecurring).mockReturnValue({ mutate: jest.fn() } as never);
  jest.mocked(useDeleteEntry).mockReturnValue({ mutate: remove } as never);
  jest.mocked(useRestoreEntries).mockReturnValue({ mutate: restore } as never);
  jest
    .mocked(useReceiptSync)
    .mockReturnValue({ waiting: 0, importNow: jest.fn(), importing: false });
});

const show = async (entries: unknown[]) => {
  jest.mocked(useEntries).mockReturnValue(loaded(entries));
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <MoneyHome />
    </SafeAreaProvider>,
  );
  return userEvent.setup();
};
const hidden = { includeHiddenElements: true };

it('deletes an entry from its swipe button and brings it back with Undo (F10)', async () => {
  const gone: Removed = { entries: [entry('a')], items: [] };
  remove.mockImplementation((_id: string, o: { onSuccess: (r: Removed) => void }) =>
    o.onSuccess(gone),
  );
  const user = await show([entry('a')]);
  await user.press(screen.getByTestId('money-swipe-a-archive', hidden));
  expect(remove).toHaveBeenCalledWith('a', expect.anything());
  await user.press(screen.getByTestId('money-undo'));
  expect(restore).toHaveBeenCalledWith(gone, expect.anything());
  expect(screen.queryByTestId('money-undo-bar')).not.toBeOnTheScreen();
});

it('repeats an entry from its swipe button (F10)', async () => {
  const user = await show([entry('a')]);
  await user.press(screen.getByTestId('money-swipe-a-edit', hidden));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/money/entry', params: { copy: 'a' } });
});

it('gives a line of a receipt no Delete, as Wallet would bring it back', async () => {
  await show([entry('a', { sourceRef: 'wallet:r1:0' })]);
  expect(screen.getByTestId('money-entry-a')).toBeOnTheScreen();
  expect(screen.queryByTestId('money-swipe-a-archive', hidden)).not.toBeOnTheScreen();
});

it('reaches the months to come while something is planned in them, and adds there (F12)', async () => {
  const user = await show([entry('rent', { date: '2026-12-05' })]);
  await user.press(screen.getByTestId('money-month-next'));
  expect(screen.getByTestId('money-month-label')).toHaveTextContent('December 2026');
  expect(screen.getByTestId('money-day-2026-12-05')).toHaveTextContent(/Planned · 05\.12\.2026/);
  expect(screen.getByTestId('money-month-next')).toBeDisabled();
  await user.press(screen.getByTestId('money-add'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/money/entry',
    params: { date: '2026-12-02' },
  });
});

it('shows payouts, so the totals add up (F14)', async () => {
  const income = { kind: 'income', amountMinor: 100000, amountRsdMinor: 100000 } as const;
  const payout = { kind: 'payout', amountMinor: 200000, amountRsdMinor: 200000 } as const;
  await show([entry('a', income), entry('b', { ...payout, categoryId: null })]);
  expect(screen.getByTestId('money-total-payout')).toHaveTextContent(/2\.000/);
  expect(screen.getByTestId('money-total-balance')).toHaveTextContent(/Left.*3\.000/);
});

it('shows a budget at 80% and opens Budgets (F18)', async () => {
  jest
    .mocked(useBudgets)
    .mockReturnValue(loaded([{ categoryId: 'food', fromMonth: '2026-01', limitMinor: 12000 }]));
  const user = await show([entry('a')]);
  expect(screen.getByTestId('money-budget-strip-food')).toHaveTextContent(
    /100 of 120 · 20 RSD left/,
  );
  await user.press(screen.getByTestId('money-budget-strip'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/money/budgets',
    params: { month: '2026-11' },
  });
});

it('marks a typed entry that a scanned receipt repeats (F26)', async () => {
  await show([entry('typed'), entry('r', { sourceRef: 'wallet:r1:0', note: 'Maxi' })]);
  expect(screen.getByTestId('money-entry-duplicate-typed')).toHaveTextContent(/Maxi/);
});

it('names what was bought on the lines of a receipt (F2)', async () => {
  const line = { source: 'wallet', note: 'Maxi' } as const;
  const user = await show([
    entry('a', { ...line, sourceRef: 'wallet:r1:0', itemName: 'Mleko' }),
    entry('b', { ...line, sourceRef: 'wallet:r1:1', itemName: 'Hleb' }),
  ]);
  expect(screen.queryByTestId('money-entry-a')).not.toBeOnTheScreen();
  await user.press(screen.getByTestId('money-receipt-r1'));
  expect(screen.getByTestId('money-entry-a')).toHaveTextContent(/Mleko/);
  await user.press(screen.getByTestId('money-entry-a'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/money/entry', params: { id: 'a' } });
});

it('lets the undo bar go by itself', async () => {
  jest.useFakeTimers();
  remove.mockImplementation((_id: string, o: { onSuccess: (r: Removed) => void }) =>
    o.onSuccess({ entries: [entry('a')], items: [] }),
  );
  jest.mocked(useEntries).mockReturnValue(loaded([entry('a')]));
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <MoneyHome />
    </SafeAreaProvider>,
  );
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  await user.press(screen.getByTestId('money-swipe-a-archive', hidden));
  expect(screen.getByTestId('money-undo-bar')).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTime(10_000));
  expect(screen.queryByTestId('money-undo-bar')).not.toBeOnTheScreen();
  jest.useRealTimers();
});
