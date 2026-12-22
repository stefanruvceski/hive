import { render, screen, userEvent } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MoneyCategory } from './index';
import { useBusinesses } from '../../data/business-queries';
import {
  useActiveView,
  useArchiveCategory,
  useCategories,
  useMergeCategory,
  useReorderCategories,
  useSaveCategory,
  useSetView,
} from '../../data/queries';
import { MoneyCategories } from '../categories';
import { category, loaded, metrics } from '../test-data';

jest.mock('../../data/queries');
jest.mock('../../data/business-queries');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

const save = jest.fn();
const merge = jest.fn();
const reorder = jest.fn();
const archive = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(useCategories)
    .mockReturnValue(
      loaded([
        category('food', { name: 'Food' }),
        category('fun', { name: 'Fun' }),
        category('pay', { name: 'Salary', kind: 'income' }),
        category('old', { name: 'fun', archivedAt: '2026-01-01' }),
      ]),
    );
  jest.mocked(useActiveView).mockReturnValue(loaded('private'));
  jest.mocked(useBusinesses).mockReturnValue(loaded([]));
  jest.mocked(useSetView).mockReturnValue({ mutate: jest.fn() } as never);
  jest.mocked(useSaveCategory).mockReturnValue({ mutate: save } as never);
  jest.mocked(useMergeCategory).mockReturnValue({ mutate: merge } as never);
  jest.mocked(useReorderCategories).mockReturnValue({ mutate: reorder } as never);
  jest.mocked(useArchiveCategory).mockReturnValue({ mutate: archive } as never);
});
const show = async (element: ReactElement) => {
  await render(<SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>);
  return userEvent.setup();
};

it('takes an emoji of any length and refuses text (F23)', async () => {
  const user = await show(<MoneyCategory id="food" space="private" />);
  const emoji = screen.getByTestId('money-category-emoji');
  await user.clear(emoji);
  await user.type(emoji, 'ab');
  await user.press(screen.getByTestId('money-category-save'));
  expect(screen.getByTestId('money-category-error')).toHaveTextContent(/one emoji/);
  await user.clear(emoji);
  await user.paste(emoji, '👨‍👩‍👧‍👦');
  await user.press(screen.getByTestId('money-category-save'));
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ emoji: '👨‍👩‍👧‍👦' }), expect.anything());
});

it('moves a category within its own list (F26)', async () => {
  const user = await show(<MoneyCategory id="food" space="private" />);
  expect(screen.getByTestId('money-category-up')).toBeDisabled();
  await user.press(screen.getByTestId('money-category-down'));
  expect(reorder).toHaveBeenCalledWith(['fun', 'food'], expect.anything());
});

it('merges into another category only after a confirmation (F26)', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const user = await show(<MoneyCategory id="food" space="private" />);
  expect(screen.queryByTestId('money-category-into-pay')).not.toBeOnTheScreen();
  await user.press(screen.getByTestId('money-category-into-fun'));
  await user.press(screen.getByTestId('money-category-merge'));
  expect(merge).not.toHaveBeenCalled();
  alert.mock.calls[0]?.[2]?.find((button) => button.style === 'destructive')?.onPress?.();
  expect(merge).toHaveBeenCalledWith({ from: 'food', into: 'fun' }, expect.anything());
  alert.mockRestore();
});

it('does not restore a category whose name is taken by now', async () => {
  const user = await show(<MoneyCategories />);
  await user.press(
    screen.getByTestId('money-category-old-archive', { includeHiddenElements: true }),
  );
  expect(archive).not.toHaveBeenCalled();
  expect(screen.getByTestId('money-categories-error')).toBeOnTheScreen();
});
