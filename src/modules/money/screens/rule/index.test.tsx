import { render, screen, userEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MoneyRule } from './index';
import { useBusinesses } from '../../data/business-queries';
import { useActiveView, useSetView, useCategories } from '../../data/queries';
import { useRecurring, useSaveRule } from '../../data/recurring-queries';
import { category, loaded, metrics } from '../test-data';

jest.mock('../../data/queries');
jest.mock('../../data/business-queries');
jest.mock('../../data/recurring-queries');
jest.mock('expo-router', () => ({
  // The unsaved-changes guard (useConfirmDiscard) has its own test.
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(() => () => undefined),
  router: { push: jest.fn(), back: jest.fn() },
}));
// Monday 2 November 2026.
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-11-02' }));

const save = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useRecurring).mockReturnValue(loaded([]));
  jest
    .mocked(useCategories)
    .mockReturnValue(
      loaded([
        category('food', { name: 'Food' }),
        category('salary', { name: 'Salary', kind: 'income' }),
      ]),
    );
  jest.mocked(useActiveView).mockReturnValue(loaded('private'));
  jest.mocked(useBusinesses).mockReturnValue(loaded([]));
  jest.mocked(useSetView).mockReturnValue({ mutate: jest.fn() } as never);
  jest.mocked(useSaveRule).mockReturnValue({ mutate: save } as never);
});

const renderScreen = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <MoneyRule />
    </SafeAreaProvider>,
  );

describe('MoneyRule', () => {
  it('saves a monthly income rule', async () => {
    await renderScreen();
    const user = userEvent.setup();

    await user.press(screen.getByTestId('money-rule-kind-income'));
    await user.type(screen.getByTestId('money-rule-amount'), '80000');
    await user.press(screen.getByTestId('money-rule-category-salary'));
    await user.clear(screen.getByTestId('money-rule-day'));
    await user.type(screen.getByTestId('money-rule-day'), '5');
    await user.press(screen.getByTestId('money-rule-save'));

    expect(save).toHaveBeenCalledWith(
      {
        id: undefined,
        space: 'private',
        businessId: null,
        kind: 'income',
        amountMinor: 8000000,
        currency: 'RSD',
        categoryId: 'salary',
        note: '',
        frequency: 'monthly',
        day: 5,
        startDate: '2026-11-02',
      },
      expect.anything(),
    );
  });

  it('checks the amount, category and day', async () => {
    await renderScreen();
    const user = userEvent.setup();

    await user.press(screen.getByTestId('money-rule-save'));
    expect(screen.getByTestId('money-rule-error')).toHaveTextContent(/amount/);
    await user.type(screen.getByTestId('money-rule-amount'), '10');
    await user.press(screen.getByTestId('money-rule-save'));
    expect(screen.getByTestId('money-rule-error')).toHaveTextContent(/category/);
    await user.press(screen.getByTestId('money-rule-category-food'));
    // A weekday is picked from chips (F23), so only a day of the month can be wrong.
    await user.clear(screen.getByTestId('money-rule-day'));
    await user.type(screen.getByTestId('money-rule-day'), '45');
    await user.press(screen.getByTestId('money-rule-save'));
    expect(screen.getByTestId('money-rule-error')).toHaveTextContent(/Day must be 1 to 31/);
    expect(save).not.toHaveBeenCalled();
  });
});

const savedRule = {
  id: 'r1',
  space: 'private',
  businessId: null,
  kind: 'expense',
  amountMinor: 50000,
  currency: 'RSD',
  categoryId: 'old',
  note: '',
  frequency: 'monthly',
  day: 20,
  startDate: '2026-01-01',
  endDate: null,
};

const renderRule = (id: string) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <MoneyRule id={id} />
    </SafeAreaProvider>,
  );

describe('MoneyRule, edge cases', () => {
  it('says so when the rule no longer exists', async () => {
    await renderRule('gone');
    expect(screen.getByTestId('money-rule-missing')).toBeOnTheScreen();
    expect(screen.queryByTestId('money-rule-save')).not.toBeOnTheScreen();
  });

  it('keeps the archived category the rule uses while editing it', async () => {
    jest.mocked(useRecurring).mockReturnValue(loaded([savedRule]));
    jest
      .mocked(useCategories)
      .mockReturnValue(
        loaded([
          category('food', { name: 'Food' }),
          category('old', { name: 'Old', archivedAt: '2026-06-01T00:00:00.000Z' }),
        ]),
      );
    await renderRule('r1');
    const user = userEvent.setup();

    expect(screen.getByTestId('money-rule-category-old')).toBeOnTheScreen();
    await user.press(screen.getByTestId('money-rule-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'r1', categoryId: 'old' }),
      expect.anything(),
    );
  });

  it('moves an out-of-range day to today’s weekday when the rule turns weekly', async () => {
    jest.mocked(useRecurring).mockReturnValue(loaded([savedRule]));
    jest.mocked(useCategories).mockReturnValue(loaded([category('old', { name: 'Old' })]));
    await renderRule('r1');
    const user = userEvent.setup();

    await user.press(screen.getByTestId('money-rule-frequency-weekly'));

    // 2 November 2026 is a Monday.
    expect(screen.getByTestId('money-rule-weekday-1')).toBeChecked();
  });

  it('shows an error and allows another try when saving fails, but sends one save per tap', async () => {
    jest.mocked(useRecurring).mockReturnValue(loaded([savedRule]));
    jest.mocked(useCategories).mockReturnValue(loaded([category('old', { name: 'Old' })]));
    let fail: (() => void) | undefined;
    save.mockImplementation((_r: unknown, o: { onError: () => void }) => {
      fail = o.onError;
    });
    await renderRule('r1');
    const user = userEvent.setup();

    await user.press(screen.getByTestId('money-rule-save'));
    await user.press(screen.getByTestId('money-rule-save'));
    expect(save).toHaveBeenCalledTimes(1);

    fail?.();
    expect(await screen.findByTestId('money-rule-error')).toHaveTextContent(/Could not save/);
    await user.press(screen.getByTestId('money-rule-save'));
    expect(save).toHaveBeenCalledTimes(2);
  });
});
