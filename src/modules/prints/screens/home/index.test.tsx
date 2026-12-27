import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { canReachPrinters } from '@/lib/local-printer';

import { PrintsHome } from './index';
import {
  useCancelPrint,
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
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(canReachPrinters).mockReturnValue(true);
  jest.mocked(usePrinters).mockReturnValue(loaded([printer]));
  jest
    .mocked(usePrinterStatus)
    .mockReturnValue(loaded({ state: 'ready', problem: null, paper: 'postcard' }));
  jest.mocked(usePrintJobs).mockReturnValue(loaded([]));
  jest.mocked(useCancelPrint).mockReturnValue(mutation(cancel));
});

const renderScreen = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PrintsHome />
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
