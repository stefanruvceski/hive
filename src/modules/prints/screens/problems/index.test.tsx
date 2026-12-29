import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PrintsProblems } from './index';
import { usePrintRecord } from '../../data/queries';
import type { PrintRecord } from '../../domain/outcome';
import { loaded, metrics } from '../test-data';

jest.mock('../../data/queries');
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));

const nothing: PrintRecord = { printed: 0, ended: 0, open: 0, reasons: [], doubts: [] };

async function open(record: Partial<PrintRecord>) {
  jest.mocked(usePrintRecord).mockReturnValue(loaded({ ...nothing, ...record }));
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PrintsProblems />
    </SafeAreaProvider>,
  );
}

it('shows how many came out, and what went wrong', async () => {
  await open({
    printed: 21,
    ended: 24,
    open: 1,
    reasons: [{ name: 'colors', label: 'Wrong colors', count: 3 }],
    doubts: [{ name: 'forgotten', label: 'The printer forgot the print', count: 2 }],
  });

  expect(screen.getByTestId('prints-problems-total')).toHaveTextContent('21 of 24 came out');
  expect(screen.getByTestId('prints-problems-open')).toHaveTextContent(/^1 more print without/);
  expect(screen.getByText('Wrong colors')).toBeOnTheScreen();
  expect(screen.getByTestId('prints-problems-reason-colors')).toHaveTextContent('3');
  expect(screen.getByTestId('prints-problems-doubt-forgotten')).toHaveTextContent('2');
});

it('leaves out what never happened', async () => {
  await open({ printed: 2, ended: 2 });

  expect(screen.getByTestId('prints-problems-total')).toHaveTextContent('2 of 2 came out');
  expect(screen.queryByText('What went wrong')).not.toBeOnTheScreen();
  expect(screen.queryByText('When Hive did not know')).not.toBeOnTheScreen();
  expect(screen.queryByTestId('prints-problems-open')).not.toBeOnTheScreen();
});

it('says so when there is nothing to count, and offers to try again when it cannot be read', async () => {
  await open({});
  expect(screen.getByTestId('prints-problems-empty')).toBeOnTheScreen();
  await screen.unmount();

  const failed = { isError: true, error: new Error('SELECT failed'), refetch: jest.fn() };
  jest.mocked(usePrintRecord).mockReturnValue(failed as never);
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PrintsProblems />
    </SafeAreaProvider>,
  );
  expect(screen.getByTestId('prints-problems-error')).toBeOnTheScreen();
});
