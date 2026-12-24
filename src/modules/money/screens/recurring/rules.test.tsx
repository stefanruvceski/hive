import { render, screen, userEvent } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MoneyRecurring } from './index';
import { useBusinesses } from '../../data/business-queries';
import { useActiveView, useCategories, useSetView } from '../../data/queries';
import {
  isWaitingForRate,
  type Rule,
  useCatchUpRecurring,
  useDeleteRule,
  useRecurring,
  useSaveRule,
} from '../../data/recurring-queries';
import { MoneyRule } from '../rule';
import { business, category, loaded, metrics } from '../test-data';

jest.mock('../../data/queries');
jest.mock('../../data/business-queries');
jest.mock('../../data/recurring-queries');
jest.mock('expo-router', () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(() => () => undefined),
  router: { push: jest.fn(), back: jest.fn() },
}));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-11-02' }));

// Picks 1 August 2026.
jest.mock('@expo/ui/community/datetime-picker', () => {
  const { Pressable } = jest.requireActual('react-native');
  return {
    DateTimePicker: ({
      testID,
      onValueChange,
    }: {
      testID: string;
      onValueChange: (event: object, date: Date) => void;
    }) => <Pressable testID={testID} onPress={() => onValueChange({}, new Date(2026, 7, 1, 12))} />,
  };
});

const rule = (id: string, extra: Partial<Rule> = {}) =>
  ({
    id,
    space: 'private',
    businessId: null,
    kind: 'expense',
    amountMinor: 50000,
    currency: 'RSD',
    categoryId: 'home',
    note: '',
    frequency: 'monthly',
    day: 5,
    startDate: '2026-01-01',
    endDate: null,
    generatedThrough: '2026-11-02',
    ...extra,
  }) as Rule;

const remove = jest.fn();
const save = jest.fn();
const catchUp = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  save.mockReset();
  jest.mocked(isWaitingForRate).mockReturnValue(false);
  jest.mocked(useCategories).mockReturnValue(loaded([category('home', { name: 'Home' })]));
  jest.mocked(useActiveView).mockReturnValue(loaded('private'));
  jest.mocked(useBusinesses).mockReturnValue(loaded([]));
  jest.mocked(useSetView).mockReturnValue({ mutate: jest.fn() } as never);
  jest.mocked(useDeleteRule).mockReturnValue({ mutate: remove } as never);
  jest.mocked(useSaveRule).mockReturnValue({ mutate: save } as never);
  jest.mocked(useCatchUpRecurring).mockReturnValue({ mutate: catchUp } as never);
});

const show = async (element: ReactElement, rules: Rule[] = []) => {
  jest.mocked(useRecurring).mockReturnValue(loaded(rules));
  await render(<SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>);
  return userEvent.setup();
};
const spyAlert = () => jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

describe('the list of rules (F20)', () => {
  it('says when a rule is next due and lists what is coming up', async () => {
    await show(<MoneyRecurring />, [rule('r1'), rule('r2', { endDate: '2026-11-02' })]);
    expect(screen.getByTestId('money-rule-edit-r1')).toHaveTextContent(/next on 05\.11\.2026/);
    // Stopped today shows as stopped today (F8).
    expect(screen.getByTestId('money-rule-edit-r2')).toHaveTextContent(/stopped/);
    expect(screen.getByTestId('money-upcoming-r1-2026-11-05')).toHaveTextContent(/−500 RSD/);
    expect(screen.queryByTestId('money-upcoming-r2-2026-11-05')).not.toBeOnTheScreen();
  });

  it('deletes a rule after a confirmation', async () => {
    const alert = spyAlert();
    const user = await show(<MoneyRecurring />, [rule('r1')]);
    await user.press(screen.getByTestId('money-rule-delete-r1'));
    expect(remove).not.toHaveBeenCalled();
    alert.mock.calls[0]?.[2]?.find((button) => button.style === 'destructive')?.onPress?.();
    expect(remove).toHaveBeenCalledWith('r1', expect.anything());
    alert.mockRestore();
  });

  it('says that a foreign rule waits for a rate, and gets it on demand (D6)', async () => {
    jest.mocked(isWaitingForRate).mockReturnValue(true);
    const user = await show(<MoneyRecurring />, [rule('r1', { currency: 'EUR' })]);
    expect(screen.getByTestId('money-rule-waiting-r1')).toHaveTextContent(/Waiting for a EUR rate/);
    await user.press(screen.getByTestId('money-rule-rate-r1'));
    expect(catchUp).toHaveBeenCalledWith('2026-11-02', expect.anything());
  });

  it('names the archived business a rule belongs to (F25)', async () => {
    jest
      .mocked(useBusinesses)
      .mockReturnValue(loaded([business('b1', { name: 'Shop', archivedAt: '2026-10-01' })]));
    await show(<MoneyRecurring />, [rule('r1', { space: 'business', businessId: 'b1' })]);
    expect(screen.getByTestId('money-rule-edit-r1')).toHaveTextContent(/Shop/);
  });
});

describe('saving a rule', () => {
  const past = rule('r1');

  it('adds what is due right away (F8)', async () => {
    save.mockImplementation((_r: unknown, o: { onSuccess: () => void }) => o.onSuccess());
    const user = await show(<MoneyRule id="r1" />, [past]);
    await user.press(screen.getByTestId('money-rule-save'));
    expect(catchUp).toHaveBeenCalledWith('2026-11-02');
  });

  it('asks before adding entries for the past (F20)', async () => {
    const alert = spyAlert();
    const user = await show(<MoneyRule />);
    await user.type(screen.getByTestId('money-rule-amount'), '500');
    await user.press(screen.getByTestId('money-rule-category-home'));
    await user.press(screen.getByTestId('money-rule-start'));
    await user.press(screen.getByTestId('money-rule-start-picker'));
    await user.press(screen.getByTestId('money-rule-save'));

    expect(save).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0]?.[2];
    // Day 2 of August, September and October.
    expect(buttons?.map((button) => button.text)).toEqual([
      'Cancel',
      'Only from today',
      'Add 3 entries',
    ]);
    buttons?.[1]?.onPress?.();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ startDate: '2026-08-01', skipPast: true }),
      expect.anything(),
    );
    alert.mockRestore();
  });
});
