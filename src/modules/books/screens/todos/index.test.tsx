import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { hideSnackbar } from '@/components/ui/snackbar';

import { BooksTodos } from './index';
import { useBooxAccount } from '../../data/account-queries';
import {
  useDeleteFromList,
  useRestoreToList,
  useSaveTodo,
  useSyncList,
  useTickTodo,
  useTodos,
  useUnsent,
} from '../../data/list-queries';
import { BooxError } from '../../domain/boox';
import { renderScreen } from '../render';
import { fails, loaded, mutation, succeeds } from '../test-data';

jest.mock('../../data/account-queries');
jest.mock('../../data/list-queries');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  usePreventRemove: () => jest.fn(),
}));

const sync = jest.fn();
const syncing = (over: object = {}) =>
  jest.mocked(useSyncList).mockReturnValue(mutation(sync, over));

beforeEach(() => {
  jest.clearAllMocks();
  hideSnackbar();
  jest.mocked(useBooxAccount).mockReturnValue(loaded('me@example.com'));
  jest.mocked(useTodos).mockReturnValue(
    loaded([
      { id: 't1', title: 'Milk', done: false },
      { id: 't2', title: 'Bread', done: true },
    ]),
  );
  jest.mocked(useUnsent).mockReturnValue(loaded(false));
  jest.mocked(useSaveTodo).mockReturnValue(mutation(succeeds()));
  jest.mocked(useTickTodo).mockReturnValue(mutation(succeeds()));
  jest.mocked(useDeleteFromList).mockReturnValue(mutation(succeeds()));
  jest.mocked(useRestoreToList).mockReturnValue(mutation(succeeds()));
  syncing();
});
afterEach(() => jest.useRealTimers());

it('syncs when it opens, and once more a moment after some changes', async () => {
  const user = await renderScreen(<BooksTodos />);
  expect(sync).toHaveBeenCalledTimes(1);
  await user.press(screen.getByRole('checkbox', { name: 'Milk' }));
  await user.press(screen.getByRole('checkbox', { name: 'Bread' }));
  expect(sync).toHaveBeenCalledTimes(1);
  await act(async () => new Promise((resolve) => setTimeout(resolve, 1700)));
  expect(sync).toHaveBeenCalledTimes(2);
});

it('sends a change made just before leaving', async () => {
  const user = await renderScreen(<BooksTodos />);
  await user.press(screen.getByRole('checkbox', { name: 'Milk' }));
  await screen.unmount();
  expect(sync).toHaveBeenCalledTimes(2);
});

it('adds, changes and deletes, with Undo', async () => {
  const save = succeeds();
  const row = { id: 't1', title: 'Milk' };
  const remove = succeeds(row);
  const restore = succeeds();
  jest.mocked(useSaveTodo).mockReturnValue(mutation(save));
  jest.mocked(useDeleteFromList).mockReturnValue(mutation(remove));
  jest.mocked(useRestoreToList).mockReturnValue(mutation(restore));
  const user = await renderScreen(<BooksTodos />);
  await user.press(screen.getByRole('button', { name: 'Add a to-do' }));
  await user.press(screen.getByTestId('books-todo-save'));
  expect(screen.getByTestId('books-todo-text-error')).toBeOnTheScreen();
  await user.type(screen.getByLabelText('Text'), 'Eggs');
  await user.press(screen.getByTestId('books-todo-save'));
  expect(save).toHaveBeenLastCalledWith({ id: null, title: 'Eggs' }, expect.anything());
  expect(screen.queryByTestId('books-todo-save')).not.toBeOnTheScreen();

  await user.press(screen.getByRole('button', { name: 'Change Milk' }));
  expect(screen.getByLabelText('Text')).toHaveDisplayValue('Milk');
  await user.press(screen.getByTestId('books-todo-delete'));
  expect(remove).toHaveBeenCalledWith('t1', expect.anything());
  await user.press(screen.getByRole('button', { name: 'Undo' }));
  expect(restore).toHaveBeenCalledWith(row, expect.anything());
});

it('keeps the form open when saving fails', async () => {
  jest.mocked(useSaveTodo).mockReturnValue(mutation(fails(new Error('disk full'))));
  const user = await renderScreen(<BooksTodos />);
  await user.press(screen.getByTestId('books-todos-add'));
  await user.type(screen.getByLabelText('Text'), 'Eggs');
  await user.press(screen.getByTestId('books-todo-save'));
  expect(screen.getByTestId('books-todo-text-error')).toHaveTextContent(/Could not save/);
});

it.each([
  [{ isPending: true }, false, /Checking/],
  [{ error: new BooxError('offline') }, true, /Can’t reach BOOX/],
  [{}, true, /Not at BOOX yet/],
  [{}, false, /In step/],
])('says how the list stands (%j, unsent %p)', async (over, unsent, text) => {
  syncing(over);
  jest.mocked(useUnsent).mockReturnValue(loaded(unsent));
  const user = await renderScreen(<BooksTodos />);
  expect(screen.getByTestId('books-todos-sync-text')).toHaveTextContent(text);
  sync.mockClear();
  await user.press(screen.getByTestId('books-todos-sync'));
  expect(sync).toHaveBeenCalledTimes('isPending' in over ? 0 : 1);
});

it('works without an account, and leads to it', async () => {
  jest.mocked(useBooxAccount).mockReturnValue(loaded(null));
  jest.mocked(useTodos).mockReturnValue(loaded([]));
  const user = await renderScreen(<BooksTodos />);
  expect(screen.getByTestId('books-todos-empty')).toBeOnTheScreen();
  expect(sync).not.toHaveBeenCalled();
  await user.press(screen.getByTestId('books-todos-connect'));
  expect(router.push).toHaveBeenCalledWith('/books/account');
});
