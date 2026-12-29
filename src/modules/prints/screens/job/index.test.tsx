import { act, render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { hideSnackbar, SnackbarHost } from '@/components/ui/snackbar';
import { canReachPrinters, PrinterConnectionError } from '@/lib/local-printer';

import { PrintsJob } from './index';
import {
  type PrintDetails,
  useArchivePrints,
  useDeletePrints,
  useFollowPrints,
  usePrint,
  usePrintAgain,
  usePrinters,
  usePrinterStatus,
  useSettlePrint,
  useSharePrint,
  useUndeletePrints,
  useUnsettlePrint,
} from '../../data/queries';
import { job, loaded, metrics, mutation, printer } from '../test-data';

jest.mock('../../data/queries');
jest.mock('@/lib/local-printer', () => ({
  ...jest.requireActual('@/lib/local-printer'),
  canReachPrinters: jest.fn(),
}));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), dismissTo: jest.fn(), canGoBack: () => true },
}));

const again = jest.fn();
const archive = jest.fn();
const remove = jest.fn();
const undelete = jest.fn();
const settle = jest.fn();
const unsettle = jest.fn();
const share = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  hideSnackbar();
  jest.mocked(canReachPrinters).mockReturnValue(true);
  jest.mocked(usePrinters).mockReturnValue(loaded([printer]));
  jest
    .mocked(usePrinterStatus)
    .mockReturnValue(loaded({ state: 'ready', problem: null, paper: 'postcard' }));
  jest.mocked(usePrintAgain).mockReturnValue(mutation(again));
  jest.mocked(useArchivePrints).mockReturnValue(mutation(archive));
  jest.mocked(useDeletePrints).mockReturnValue(mutation(remove));
  jest.mocked(useUndeletePrints).mockReturnValue(mutation(undelete));
  jest.mocked(useSettlePrint).mockReturnValue(mutation(settle));
  jest.mocked(useUnsettlePrint).mockReturnValue(mutation(unsettle));
  jest.mocked(useSharePrint).mockReturnValue(mutation(share));
});

const picture = 'file:///kept/j1.view.jpg';

async function open(over: Partial<PrintDetails> = {}) {
  const print = { ...job({ picture }), printer, ...over };
  jest.mocked(usePrint).mockReturnValue(loaded(print));
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PrintsJob id="j1" />
      <SnackbarHost />
    </SafeAreaProvider>,
  );
  return { user: userEvent.setup(), print };
}

it('shows the picture and everything about the print', async () => {
  const { user } = await open({ photos: 3 });

  expect(screen.getByLabelText('The printed sheet')).toBeOnTheScreen();
  expect(screen.getByTestId('prints-job-status')).toHaveTextContent('Printed');
  expect(screen.getByTestId('prints-job-paper')).toHaveTextContent(/^Postcard/);
  expect(screen.getByTestId('prints-job-photos')).toHaveTextContent('3');
  expect(screen.getByTestId('prints-job-copies-printed')).toHaveTextContent('2');
  expect(screen.getByTestId('prints-job-printer')).toHaveTextContent('Kitchen SELPHY');
  // In the time of the phone: Belgrade.
  expect(screen.getByTestId('prints-job-sent')).toHaveTextContent(/14:34/);
  expect(screen.getByTestId('prints-job-took')).toHaveTextContent('1 min');
  expect(screen.getByTestId('prints-job-kept')).toHaveTextContent(/until .*2027/);

  await user.press(screen.getByTestId('prints-job-share'));
  expect(share).toHaveBeenCalledWith('j1', expect.anything());
});

it('prints it again once, in as many copies as asked, and goes to the list', async () => {
  const { user, print } = await open();
  await user.press(screen.getByTestId('prints-job-more'));
  await user.press(screen.getByTestId('prints-job-again'));
  await user.press(screen.getByTestId('prints-job-again'));

  expect(again).toHaveBeenCalledTimes(1);
  expect(again).toHaveBeenCalledWith({ job: print, printer, copies: 2 }, expect.anything());
  await act(() => again.mock.calls[0]?.[1].onError(new PrinterConnectionError('unreachable')));
  expect(screen.getByTestId('prints-job-error')).toHaveTextContent(/does not answer/);

  await user.press(screen.getByTestId('prints-job-again'));
  await act(() => again.mock.calls[1]?.[1].onSuccess());
  expect(router.dismissTo).toHaveBeenCalledWith('/prints');
});

it('says which paper it needs when another one is in the printer', async () => {
  jest
    .mocked(usePrinterStatus)
    .mockReturnValue(loaded({ state: 'ready', problem: null, paper: 'l' }));
  await open();

  expect(screen.getByTestId('prints-job-other-paper')).toHaveTextContent(/L, 89.*needs Postcard/);
});

it('uses another printer when its own was removed, and says when there is none', async () => {
  const other = { ...printer, id: 'p2', name: 'Office' };
  jest.mocked(usePrinters).mockReturnValue(loaded([other]));
  const { user } = await open({ printer: null, printerId: null });
  expect(screen.getByTestId('prints-job-printer')).toHaveTextContent('Removed');
  await user.press(screen.getByTestId('prints-job-again'));
  expect(again).toHaveBeenCalledWith(
    expect.objectContaining({ printer: other }),
    expect.anything(),
  );
  await screen.unmount();

  jest.mocked(usePrinters).mockReturnValue(loaded([]));
  const { user: next } = await open({ printer: null });
  await next.press(screen.getByTestId('prints-job-again'));
  expect(screen.getByTestId('prints-job-error')).toHaveTextContent(/Choose your printer/);
});

it('cannot be printed or shared without its picture', async () => {
  await open({ picture: null });

  expect(screen.getByTestId('prints-job-kept')).toHaveTextContent(/cannot be printed again/);
  expect(screen.queryByTestId('prints-job-again')).not.toBeOnTheScreen();
  expect(screen.queryByTestId('prints-job-share')).not.toBeOnTheScreen();
  expect(screen.getByTestId('prints-job-delete')).toBeOnTheScreen();
});

it('asks how a print without an answer ended, and why it failed', async () => {
  const { user } = await open({ status: 'unknown', doubt: 'forgotten' });
  expect(screen.getByTestId('prints-job-doubt')).toHaveTextContent(/no longer knows this print/);
  await user.press(screen.getByRole('button', { name: 'Edit status' }));
  expect(screen.getByTestId('prints-outcome-save')).toBeDisabled();

  await user.press(screen.getByRole('radio', { name: 'Failed' }));
  expect(screen.getByTestId('prints-outcome-save')).toBeDisabled();
  await user.press(screen.getByRole('radio', { name: 'Wrong colors' }));
  await user.press(screen.getByTestId('prints-outcome-save'));
  await user.press(screen.getByTestId('prints-outcome-save'));
  expect(settle).toHaveBeenCalledTimes(1);
  expect(settle).toHaveBeenLastCalledWith(
    { id: 'j1', outcome: { printed: false, reason: 'colors' } },
    expect.anything(),
  );

  // Not saved: it can be tried again, also with the other answer.
  await act(() => settle.mock.calls[0]?.[1].onError());
  await user.press(screen.getByRole('radio', { name: 'Printed' }));
  expect(screen.queryByRole('radio', { name: 'Wrong colors' })).not.toBeOnTheScreen();
  await user.press(screen.getByTestId('prints-outcome-save'));
  expect(settle).toHaveBeenLastCalledWith(
    { id: 'j1', outcome: { printed: true } },
    expect.anything(),
  );

  const before = { id: 'j1', status: 'unknown' };
  await act(() => settle.mock.calls[1]?.[1].onSuccess(before));
  expect(screen.queryByTestId('prints-outcome-save')).not.toBeOnTheScreen();
  expect(screen.getByTestId('snackbar')).toHaveTextContent(/Marked as printed/);
  await user.press(screen.getByTestId('snackbar-action'));
  expect(unsettle).toHaveBeenCalledWith(before, expect.anything());
});

it('can correct every print, but not while its photo is going out', async () => {
  const { user } = await open({
    status: 'failed',
    problem: 'marks',
    settledAt: '2026-12-27T14:00:00.000Z',
    hiveSaid: 'completed',
  });
  expect(screen.getByTestId('prints-job-problem')).toHaveTextContent('Lines or spots');
  expect(screen.getByTestId('prints-job-settled')).toHaveTextContent(/You said so.*“Printed”/);
  expect(screen.queryByTestId('prints-job-took')).not.toBeOnTheScreen();
  await user.press(screen.getByTestId('prints-job-edit-status'));
  expect(screen.getByRole('radio', { name: 'Failed' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Lines or spots' })).toBeChecked();
  await user.press(screen.getByTestId('prints-outcome-cancel'));
  expect(screen.queryByTestId('prints-outcome-save')).not.toBeOnTheScreen();
  expect(settle).not.toHaveBeenCalled();
  await screen.unmount();

  await open({ status: 'sending', finishedAt: null });
  expect(screen.queryByTestId('prints-job-edit-status')).not.toBeOnTheScreen();
});

it('is put away or deleted, closes, and offers Undo', async () => {
  const { user, print } = await open();
  await user.press(screen.getByTestId('prints-job-archive'));
  expect(archive).toHaveBeenCalledWith({ ids: ['j1'], archived: true }, expect.anything());

  await user.press(screen.getByTestId('prints-job-delete'));
  expect(router.back).not.toHaveBeenCalled();
  await act(() => remove.mock.calls[0]?.[1].onSuccess([print]));
  expect(router.back).toHaveBeenCalledTimes(1);
  await user.press(screen.getByTestId('snackbar-action'));
  expect(undelete).toHaveBeenCalledWith([print], expect.anything());
});

it('follows one that is still going, which cannot be put away yet', async () => {
  await open({ status: 'printing', finishedAt: null });

  expect(useFollowPrints).toHaveBeenLastCalledWith(true);
  expect(screen.queryByTestId('prints-job-archive')).not.toBeOnTheScreen();
  expect(screen.queryByTestId('prints-job-took')).not.toBeOnTheScreen();
});

it('says so when the print was deleted', async () => {
  jest.mocked(usePrint).mockReturnValue(loaded(null));
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PrintsJob id="gone" />
    </SafeAreaProvider>,
  );
  expect(screen.getByTestId('prints-job-empty')).toBeOnTheScreen();
});
