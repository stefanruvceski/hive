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

it('asks how a print without an answer ended', async () => {
  const { user } = await open({ status: 'unknown' });
  await user.press(screen.getByTestId('prints-job-printed'));
  expect(settle).toHaveBeenLastCalledWith({ id: 'j1', printed: true });
  await user.press(screen.getByTestId('prints-job-not-printed'));
  expect(settle).toHaveBeenLastCalledWith({ id: 'j1', printed: false });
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
