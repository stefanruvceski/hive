import { act, render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { hideSnackbar, SnackbarHost } from '@/components/ui/snackbar';
import { canReachPrinters } from '@/lib/local-printer';

import { PrintsHome } from './index';
import {
  useArchivePrints,
  useCancelPrint,
  useDeletePrints,
  useFollowPrints,
  usePrinters,
  usePrinterStatus,
  usePrintJobs,
} from '../../data/queries';
import { job, loaded, metrics, mutation, printer } from '../test-data';

// The database and printer boundary: the module's hooks (09 §5). Domain logic is tested directly.
jest.mock('../../data/queries');
jest.mock('@/lib/local-printer', () => ({
  ...jest.requireActual('@/lib/local-printer'),
  canReachPrinters: jest.fn(),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

const cancel = jest.fn();
const archive = jest.fn();
const remove = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  hideSnackbar();
  jest.mocked(canReachPrinters).mockReturnValue(true);
  jest.mocked(usePrinters).mockReturnValue(loaded([printer]));
  jest
    .mocked(usePrinterStatus)
    .mockReturnValue(loaded({ state: 'ready', problem: null, paper: 'postcard' }));
  jest.mocked(usePrintJobs).mockReturnValue(loaded([]));
  jest.mocked(useCancelPrint).mockReturnValue(mutation(cancel));
  jest.mocked(useArchivePrints).mockReturnValue(mutation(archive));
  jest.mocked(useDeletePrints).mockReturnValue(mutation(remove));
});

const renderScreen = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PrintsHome />
      <SnackbarHost />
    </SafeAreaProvider>,
  );

describe('PrintsHome', () => {
  it('sends a new user to find the printer', async () => {
    jest.mocked(usePrinters).mockReturnValue(loaded([]));
    await renderScreen();

    expect(screen.getByTestId('prints-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('prints-new')).not.toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId('prints-find-printer'));
    expect(router.push).toHaveBeenCalledWith('/prints/printer');
  });

  it('shows the printer and its paper, and starts a print', async () => {
    await renderScreen();

    expect(screen.getByTestId('prints-status')).toHaveTextContent('Ready · Postcard, 100 × 148 mm');
    await userEvent.setup().press(screen.getByRole('button', { name: 'Print a photo' }));
    expect(router.push).toHaveBeenCalledWith('/prints/edit');
  });

  it('says what the printer needs', async () => {
    jest
      .mocked(usePrinterStatus)
      .mockReturnValue(loaded({ state: 'stopped', problem: 'paper-jam', paper: null }));
    await renderScreen();

    expect(screen.getByTestId('prints-status')).toHaveTextContent(/Paper is jammed/);
  });

  it('lists the prints, follows the one that is going and cancels it', async () => {
    const going = job({ id: 'j2', status: 'printing', finishedAt: null });
    jest
      .mocked(usePrintJobs)
      .mockReturnValue(
        loaded([
          going,
          job(),
          job({ id: 'j3', status: 'failed', problem: 'no-ribbon' }),
          job({ id: 'j4', status: 'unknown' }),
        ]),
      );
    await renderScreen();

    expect(useFollowPrints).toHaveBeenLastCalledWith(true);
    expect(screen.getByText('Printed')).toBeOnTheScreen();
    expect(screen.getByText(/ink ribbon/)).toBeOnTheScreen();
    expect(screen.getByText('Check the printer')).toBeOnTheScreen();
    expect(screen.queryByTestId('prints-cancel-j1')).not.toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId('prints-cancel-j2'));
    expect(cancel).toHaveBeenCalledWith(going, expect.anything());
  });

  it('opens a print, and puts it away or deletes it with a swipe', async () => {
    jest
      .mocked(usePrintJobs)
      .mockReturnValue(loaded([job({ picture: 'file:///kept/j1.view.jpg' }), job({ id: 'j2' })]));
    await renderScreen();
    const user = userEvent.setup();

    expect(screen.getByTestId('prints-picture-j1')).toBeOnTheScreen();
    expect(screen.queryByTestId('prints-picture-j2')).not.toBeOnTheScreen();
    // In the time of the phone: Belgrade.
    expect(screen.getByTestId('prints-open-j1')).toHaveTextContent(/2 copies.*14:34/);
    await user.press(screen.getByTestId('prints-open-j1'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/prints/job/[id]',
      params: { id: 'j1' },
    });

    await user.press(screen.getByTestId('prints-swipe-j1-edit', { includeHiddenElements: true }));
    expect(archive).toHaveBeenLastCalledWith({ ids: ['j1'], archived: true }, expect.anything());
    await act(() => archive.mock.calls[0]?.[1].onSuccess());
    await user.press(screen.getByTestId('snackbar-action'));
    expect(archive).toHaveBeenLastCalledWith({ ids: ['j1'], archived: false }, expect.anything());

    await user.press(
      screen.getByTestId('prints-swipe-j2-archive', { includeHiddenElements: true }),
    );
    expect(remove).toHaveBeenLastCalledWith(['j2'], expect.anything());
    await act(() => remove.mock.calls[0]?.[1].onError());
    expect(screen.getByTestId('snackbar')).toHaveTextContent(/not saved/);
  });

  it('archives everything that has ended at once, and leads to the archive', async () => {
    const going = job({ id: 'j3', status: 'printing', finishedAt: null });
    jest.mocked(usePrintJobs).mockReturnValue(loaded([going, job(), job({ id: 'j2' })]));
    await renderScreen();
    const user = userEvent.setup();

    await user.press(screen.getByTestId('prints-menu'));
    await user.press(screen.getByTestId('prints-archive-finished'));
    expect(archive).toHaveBeenCalledWith({ ids: ['j1', 'j2'], archived: true }, expect.anything());
    await act(() => archive.mock.calls[0]?.[1].onSuccess());
    expect(screen.getByTestId('snackbar')).toHaveTextContent(/2 prints archived/);

    await user.press(screen.getByTestId('prints-menu'));
    await user.press(screen.getByTestId('prints-archived'));
    expect(router.push).toHaveBeenCalledWith('/prints/archive');
  });

  it('says why Hive does not know, and leads to what goes wrong', async () => {
    const settledAt = '2026-12-28T10:00:00.000Z';
    jest
      .mocked(usePrintJobs)
      .mockReturnValue(
        loaded([
          job({ status: 'unknown', doubt: 'forgotten' }),
          job({ id: 'j2', status: 'printing', doubt: 'no-answer', finishedAt: null }),
          job({ id: 'j3', status: 'failed', problem: 'colors', settledAt }),
        ]),
      );
    await renderScreen();

    expect(screen.getByTestId('prints-open-j1')).toHaveTextContent(/no longer knows this print/);
    expect(screen.getByText('Asking the printer')).toBeOnTheScreen();
    expect(screen.getByText('Wrong colors')).toBeOnTheScreen();
    const user = userEvent.setup();
    await user.press(screen.getByTestId('prints-menu'));
    await user.press(screen.getByTestId('prints-to-problems'));
    expect(router.push).toHaveBeenCalledWith('/prints/problems');
  });

  it('says that an iPhone cannot print yet', async () => {
    jest.mocked(canReachPrinters).mockReturnValue(false);
    await renderScreen();

    expect(screen.getByTestId('prints-unsupported')).toBeOnTheScreen();
    expect(screen.queryByTestId('prints-new')).not.toBeOnTheScreen();
  });

  it('shows a retryable error with friendly copy', async () => {
    const failed = { isError: true, error: new Error('SELECT failed'), refetch: jest.fn() };
    jest.mocked(usePrintJobs).mockReturnValue(failed as never);
    await renderScreen();

    expect(screen.getByTestId('prints-error')).toBeOnTheScreen();
    expect(screen.queryByText(/SELECT failed/)).not.toBeOnTheScreen();
  });
});
