import { act, render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { hideSnackbar, SnackbarHost } from '@/components/ui/snackbar';

import { PrintsArchive } from './index';
import {
  useArchivedPrints,
  useArchivePrints,
  useDeletePrints,
  useUndeletePrints,
} from '../../data/queries';
import { job, loaded, metrics, mutation } from '../test-data';

jest.mock('../../data/queries');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

const archive = jest.fn();
const remove = jest.fn();
const undelete = jest.fn();
const archivedAt = '2026-12-28T10:00:00.000Z';

beforeEach(() => {
  jest.clearAllMocks();
  hideSnackbar();
  jest.mocked(useArchivePrints).mockReturnValue(mutation(archive));
  jest.mocked(useDeletePrints).mockReturnValue(mutation(remove));
  jest.mocked(useUndeletePrints).mockReturnValue(mutation(undelete));
});

const renderScreen = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PrintsArchive />
      <SnackbarHost />
    </SafeAreaProvider>,
  );

it('opens a print, puts it back and deletes it, each with Undo', async () => {
  const prints = [job({ id: 'a', archivedAt }), job({ id: 'b', archivedAt })];
  jest.mocked(useArchivedPrints).mockReturnValue(loaded(prints));
  await renderScreen();
  const user = userEvent.setup();

  await user.press(screen.getByTestId('prints-open-a'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/prints/job/[id]', params: { id: 'a' } });

  await user.press(screen.getByTestId('prints-swipe-a-edit', { includeHiddenElements: true }));
  expect(archive).toHaveBeenLastCalledWith({ ids: ['a'], archived: false }, expect.anything());
  await act(() => archive.mock.calls[0]?.[1].onSuccess());
  expect(screen.getByTestId('snackbar')).toHaveTextContent(/Print back in the list/);
  await user.press(screen.getByTestId('snackbar-action'));
  expect(archive).toHaveBeenLastCalledWith({ ids: ['a'], archived: true }, expect.anything());

  await user.press(screen.getByTestId('prints-archive-menu'));
  await user.press(screen.getByTestId('prints-archive-delete'));
  expect(remove).toHaveBeenLastCalledWith(['a', 'b'], expect.anything());
  await act(() => remove.mock.calls[0]?.[1].onSuccess(prints));
  expect(screen.getByTestId('snackbar')).toHaveTextContent(/2 prints deleted/);
  await user.press(screen.getByTestId('snackbar-action'));
  expect(undelete).toHaveBeenCalledWith(prints, expect.anything());
});

it('says how prints get here, and has no menu then', async () => {
  jest.mocked(useArchivedPrints).mockReturnValue(loaded([]));
  await renderScreen();

  expect(screen.getByTestId('prints-archive-empty')).toBeOnTheScreen();
  expect(screen.queryByTestId('prints-archive-menu')).not.toBeOnTheScreen();
});
