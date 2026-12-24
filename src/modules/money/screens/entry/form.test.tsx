import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { handOver } from '@/utils/expense-draft';

import { MoneyEntry } from './index';
import { useBusinesses } from '../../data/business-queries';
import {
  useActiveView,
  useCategories,
  useEntries,
  useItems,
  useRates,
  useSaveEntry,
  useSetReceiptCategory,
  useSetView,
} from '../../data/queries';
import { useNbsRate } from '../../data/rate-queries';
import { business, category, entry, loaded, metrics } from '../test-data';

jest.mock('../../data/queries');
jest.mock('../../data/business-queries');
jest.mock('../../data/rate-queries');
jest.mock('expo-router', () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(() => () => undefined),
  router: { push: jest.fn(), back: jest.fn() },
}));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-11-02' }));

const save = jest.fn();
const refile = jest.fn();
const retry = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  save.mockReset();
  jest.mocked(useEntries).mockReturnValue(loaded([]));
  jest.mocked(useItems).mockReturnValue(loaded([]));
  jest
    .mocked(useCategories)
    .mockReturnValue(
      loaded([category('food', { name: 'Food' }), category('fun', { name: 'Fun' })]),
    );
  jest.mocked(useRates).mockReturnValue(
    loaded([
      { currency: 'EUR', date: '2026-11-02', rate: 117.2, source: 'nbs' },
      { currency: 'USD', date: '2026-10-20', rate: 100, source: 'manual' },
    ]),
  );
  jest.mocked(useActiveView).mockReturnValue(loaded('private'));
  jest.mocked(useBusinesses).mockReturnValue(loaded([]));
  jest.mocked(useSetView).mockReturnValue({ mutate: jest.fn() } as never);
  jest
    .mocked(useNbsRate)
    .mockReturnValue({ data: undefined, failure: null, isFetching: false, retry } as never);
  jest.mocked(useSaveEntry).mockReturnValue({ mutate: save } as never);
  jest.mocked(useSetReceiptCategory).mockReturnValue({ mutate: refile } as never);
});

const show = async (props: Parameters<typeof MoneyEntry>[0] = {}) => {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <MoneyEntry {...props} />
    </SafeAreaProvider>,
  );
  return userEvent.setup();
};
const rate = () => screen.getByTestId('money-entry-rate').props.value;

it('starts from what another app handed over, as a new expense (H15)', async () => {
  const from = handOver({
    title: 'Dinner',
    date: '2026-12-10',
    amountMinor: 50_000,
    currency: 'RSD',
    items: [],
  });
  const user = await show({ from });
  await user.press(screen.getByTestId('money-entry-category-food'));
  await user.press(screen.getByTestId('money-entry-save'));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      id: undefined,
      kind: 'expense',
      amountMinor: 50_000,
      date: '2026-12-10',
      note: 'Dinner',
    }),
    expect.anything(),
  );
});

describe('the exchange rate', () => {
  it('starts over when the currency changes, so EUR is never saved at a USD rate (A5)', async () => {
    const user = await show();
    await user.type(screen.getByTestId('money-entry-amount'), '10');
    await user.press(screen.getByTestId('money-entry-currency-USD'));
    await user.clear(screen.getByTestId('money-entry-rate'));
    await user.type(screen.getByTestId('money-entry-rate'), '90');
    await user.press(screen.getByTestId('money-entry-currency-EUR'));
    expect(rate()).toBe('117,2');

    await user.press(screen.getByTestId('money-entry-category-food'));
    await user.press(screen.getByTestId('money-entry-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ currency: 'EUR', rate: 117.2, rateTyped: false }),
      expect.anything(),
    );
  });

  it('stays on screen while it is edited and wins over the suggestion (A6, F5)', async () => {
    const user = await show();
    await user.type(screen.getByTestId('money-entry-amount'), '10');
    await user.press(screen.getByTestId('money-entry-currency-EUR'));
    await fireEvent.changeText(screen.getByTestId('money-entry-rate'), '');
    expect(rate()).toBe('');
    await user.type(screen.getByTestId('money-entry-rate'), '118');
    expect(rate()).toBe('118');

    await user.press(screen.getByTestId('money-entry-category-food'));
    await user.press(screen.getByTestId('money-entry-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ rate: 118, rateTyped: true }),
      expect.anything(),
    );
  });

  it('goes back to the suggestion when it is left empty', async () => {
    const user = await show();
    await user.press(screen.getByTestId('money-entry-currency-EUR'));
    await user.clear(screen.getByTestId('money-entry-rate'));
    await fireEvent(screen.getByTestId('money-entry-rate'), 'endEditing');
    expect(rate()).toBe('117,2');
  });

  it('keeps the exact rate an entry was saved with, not the rounded one shown', async () => {
    const saved = entry('e1', { currency: 'EUR', rate: 117.123456, amountMinor: 1000 });
    jest.mocked(useEntries).mockReturnValue(loaded([saved]));
    const user = await show({ id: 'e1' });
    expect(rate()).toBe('117,1235');
    await user.press(screen.getByTestId('money-entry-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ rate: 117.123456, rateTyped: false }),
      expect.anything(),
    );
  });

  it('does not claim the NBS failed when only the amount is missing (F6)', async () => {
    const user = await show();
    await user.press(screen.getByTestId('money-entry-currency-EUR'));
    expect(screen.getByTestId('money-entry-rsd')).toHaveTextContent(/^1 EUR = 117,2 RSD/);
  });

  it('says which day an old rate is from, and offers another try (D5, D7)', async () => {
    jest.mocked(useNbsRate).mockReturnValue({
      data: undefined,
      failure: 'no connection',
      isFetching: false,
      retry,
    } as never);
    const user = await show();
    await user.press(screen.getByTestId('money-entry-currency-USD'));
    expect(screen.getByTestId('money-entry-rate-note')).toHaveTextContent(
      /Rate from 20\.10\.2026, more than a week before/,
    );
    await user.press(screen.getByTestId('money-entry-rate-retry'));
    expect(retry).toHaveBeenCalled();
  });

  it('works out the rate from what the bank charged, without remembering it for the day (F5)', async () => {
    const user = await show();
    await user.type(screen.getByTestId('money-entry-amount'), '10');
    await user.press(screen.getByTestId('money-entry-currency-EUR'));
    await user.type(screen.getByTestId('money-entry-charged'), '1190');
    expect(rate()).toBe('119');
    await user.press(screen.getByTestId('money-entry-category-food'));
    await user.press(screen.getByTestId('money-entry-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ rate: 119, rateTyped: false }),
      expect.anything(),
    );
  });
});

describe('a new entry', () => {
  it('saves a refund as money back (F11)', async () => {
    const user = await show();
    await user.type(screen.getByTestId('money-entry-amount'), '5');
    await user.press(screen.getByTestId('money-entry-refund'));
    await user.press(screen.getByTestId('money-entry-category-food'));
    await user.press(screen.getByTestId('money-entry-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'expense', amountMinor: -500 }),
      expect.anything(),
    );
  });

  it('goes on with a fresh form after "Save and add another", keeping day and category (F1)', async () => {
    save.mockImplementation((_e: unknown, o: { onSuccess: () => void }) => o.onSuccess());
    const user = await show({ date: '2026-10-15' });
    await user.type(screen.getByTestId('money-entry-amount'), '5');
    await user.type(screen.getByTestId('money-entry-note'), 'Bread');
    await user.press(screen.getByTestId('money-entry-category-fun'));
    await user.press(screen.getByTestId('money-entry-save-another'));

    expect(router.back).not.toHaveBeenCalled();
    expect(screen.getByTestId('money-entry-amount').props.value).toBe('');
    expect(screen.getByTestId('money-entry-note').props.value).toBe('');
    expect(screen.getByTestId('money-entry-category-fun')).toBeChecked();
    await user.type(screen.getByTestId('money-entry-amount'), '6');
    await user.press(screen.getByTestId('money-entry-save'));
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({ amountMinor: 600, date: '2026-10-15', categoryId: 'fun' }),
      expect.anything(),
    );
  });

  it('repeats another entry as a new one of today (F10)', async () => {
    jest
      .mocked(useEntries)
      .mockReturnValue(loaded([entry('e1', { note: 'Gym', date: '2026-09-01' })]));
    const user = await show({ copy: 'e1' });
    expect(screen.queryByTestId('money-entry-delete')).not.toBeOnTheScreen();
    await user.press(screen.getByTestId('money-entry-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: undefined,
        amountMinor: 10000,
        note: 'Gym',
        date: '2026-11-02',
      }),
      expect.anything(),
    );
  });

  it('warns when a scanned receipt already has the amount (F26)', async () => {
    jest
      .mocked(useEntries)
      .mockReturnValue(loaded([entry('r', { sourceRef: 'wallet:r1:0', note: 'Maxi' })]));
    const user = await show();
    await user.type(screen.getByTestId('money-entry-amount'), '99');
    expect(screen.queryByTestId('money-entry-duplicate')).not.toBeOnTheScreen();
    await user.clear(screen.getByTestId('money-entry-amount'));
    await user.type(screen.getByTestId('money-entry-amount'), '100');
    expect(screen.getByTestId('money-entry-duplicate')).toHaveTextContent(/Maxi/);
  });

  it('keeps the archived business and category of the entry being edited', async () => {
    jest
      .mocked(useBusinesses)
      .mockReturnValue(loaded([business('b1', { name: 'Shop', archivedAt: '2026-10-01' })]));
    jest
      .mocked(useCategories)
      .mockReturnValue(loaded([category('fuel', { space: 'business', archivedAt: '2026-10-01' })]));
    jest
      .mocked(useEntries)
      .mockReturnValue(
        loaded([entry('e1', { space: 'business', businessId: 'b1', categoryId: 'fuel' })]),
      );
    const user = await show({ id: 'e1' });
    await user.press(screen.getByTestId('money-entry-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ businessId: 'b1', categoryId: 'fuel' }),
      expect.anything(),
    );
  });
});

describe("a receipt's line (F3)", () => {
  const lines = [
    entry('a', { sourceRef: 'wallet:r1:0', source: 'wallet', note: 'Maxi', itemName: 'Mleko' }),
    entry('b', { sourceRef: 'wallet:r1:1', source: 'wallet', note: 'Maxi', itemName: 'Hleb' }),
  ];
  const change = async (scope: string) => {
    jest.mocked(useEntries).mockReturnValue(loaded(lines));
    const user = await show({ id: 'a' });
    expect(screen.getByText('Mleko')).toBeOnTheScreen();
    await user.press(screen.getByTestId('money-entry-category-fun'));
    await user.press(screen.getByTestId(`money-entry-scope-${scope}`));
    await user.press(screen.getByTestId('money-entry-save'));
  };

  it('changes its own category', async () => {
    await change('item');
    expect(refile).toHaveBeenCalledWith(
      { ids: ['a'], categoryId: 'fun', shop: undefined },
      expect.anything(),
    );
  });

  it('changes the whole receipt, and remembers the shop when asked', async () => {
    await change('shop');
    expect(refile).toHaveBeenCalledWith(
      { ids: ['a', 'b'], categoryId: 'fun', shop: 'Maxi' },
      expect.anything(),
    );
  });
});
