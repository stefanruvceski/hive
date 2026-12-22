import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { HabitsHistory } from './index';
import { useMonthCompletions, useSetMonthCompletion } from '../../data/month-queries';
import { useHabits, useSetAmount } from '../../data/queries';
import { useYear } from '../../data/year-queries';

jest.mock('../../data/queries');
jest.mock('../../data/month-queries');
jest.mock('../../data/year-queries');
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-11-12' }));

const habits = [
  { id: 'read', name: 'Read', emoji: '📚', createdAt: '2026-10-01' },
  { id: 'run', name: 'Run', emoji: '🏃', createdAt: '2026-10-01' },
];
const completions = [
  { habitId: 'read', date: '2026-11-03' },
  { habitId: 'read', date: '2026-11-04', done: false, skipped: true },
];

beforeEach(() => {
  jest.mocked(useHabits).mockReturnValue({ data: habits } as never);
  jest.mocked(useMonthCompletions).mockReturnValue({ data: completions } as never);
  jest.mocked(useSetMonthCompletion).mockReturnValue({ mutate: jest.fn() } as never);
  jest.mocked(useSetAmount).mockReturnValue({ mutate: jest.fn() } as never);
  jest.mocked(useYear).mockReturnValue({ data: { habits, completions } } as never);
});

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const renderHistory = (initialView?: 'month' | 'year') =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <HabitsHistory initialView={initialView} />
    </SafeAreaProvider>,
  );

it('opens on the month and switches to the year', async () => {
  await renderHistory();

  expect(screen.getByTestId('habits-month-screen')).toBeOnTheScreen();
  await userEvent.setup().press(screen.getByTestId('habits-history-view-year'));
  expect(screen.getByTestId('habits-year-screen')).toBeOnTheScreen();
  expect(screen.queryByTestId('habits-month-screen')).not.toBeOnTheScreen();
});

it('says the whole date and a skipped day in the month grid', async () => {
  await renderHistory('month');

  expect(screen.getByRole('checkbox', { name: /^Read, .*2026.*, skipped$/ })).toBe(
    screen.getByTestId('habits-month-cell-read-2026-11-04'),
  );
});

it('explains the shades of the year, and tells what was done on a tapped day (E20)', async () => {
  await renderHistory('year');

  expect(screen.getByTestId('habits-year-legend', { includeHiddenElements: true })).toBeTruthy();
  // 3 November 2026: a Tuesday (row 1) in the 45th week column; a day is 17 points.
  await fireEvent.press(screen.getByTestId('habits-year-days', { includeHiddenElements: true }), {
    nativeEvent: { locationX: 44 * 17 + 5, locationY: 17 + 5 },
  });
  expect(screen.getByTestId('habits-year-day')).toHaveTextContent(/2026.* · Read$/);
});
