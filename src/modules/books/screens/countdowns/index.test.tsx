import { screen } from '@testing-library/react-native';

import { useToday } from '@/hooks/use-today';

import { BooksCountdowns } from './index';
import { useBooxAccount } from '../../data/account-queries';
import {
  useCountdowns,
  useDeleteFromList,
  useRestoreToList,
  useSaveCountdown,
  useSyncList,
  useUnsent,
} from '../../data/list-queries';
import { renderScreen } from '../render';
import { loaded, mutation, succeeds } from '../test-data';

jest.mock('../../data/account-queries');
jest.mock('../../data/list-queries');
jest.mock('@/hooks/use-today');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  usePreventRemove: () => jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useToday).mockReturnValue('2026-12-31');
  jest.mocked(useBooxAccount).mockReturnValue(loaded(null));
  jest
    .mocked(useCountdowns)
    .mockReturnValue(loaded([{ id: 'c1', title: 'Sea', date: '2027-07-01' }]));
  jest.mocked(useUnsent).mockReturnValue(loaded(false));
  jest.mocked(useSyncList).mockReturnValue(mutation());
  jest.mocked(useDeleteFromList).mockReturnValue(mutation());
  jest.mocked(useRestoreToList).mockReturnValue(mutation());
});

it('counts the days, and adds a countdown for a day', async () => {
  const save = succeeds();
  jest.mocked(useSaveCountdown).mockReturnValue(mutation(save));
  const user = await renderScreen(<BooksCountdowns />);
  expect(screen.getByTestId('books-countdown-c1')).toHaveTextContent(/SeaIn 182 days/);
  await user.press(screen.getByRole('button', { name: 'Add a countdown' }));
  await user.type(screen.getByLabelText('Text'), 'Exam');
  await user.press(screen.getByTestId('books-countdown-save'));
  expect(save).toHaveBeenCalledWith(
    { id: null, title: 'Exam', date: '2026-12-31' },
    expect.anything(),
  );
});

it('starts empty', async () => {
  jest.mocked(useSaveCountdown).mockReturnValue(mutation());
  jest.mocked(useCountdowns).mockReturnValue(loaded([]));
  await renderScreen(<BooksCountdowns />);
  expect(screen.getByTestId('books-countdowns-empty')).toBeOnTheScreen();
});
