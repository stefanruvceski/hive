import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { HabitsDetail } from './index';
import {
  type Habit,
  useArchiveHabit,
  useCompletions,
  useHabits,
  useRestoreHabit,
  useSetAmount,
  useSetCompletion,
  useSetSkipped,
} from '../../data/queries';

jest.mock('../../data/queries');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() },
}));
// Wednesday 11 November 2026.
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-11-11' }));

const run = { check: jest.fn(), amount: jest.fn(), skip: jest.fn(), archive: jest.fn() };
const habit = {
  id: 'run',
  name: 'Run',
  emoji: '🏃',
  timeOfDay: 'morning',
  position: 3,
  createdAt: '2026-11-02',
  scheduleType: 'daily',
  aggregation: 'sum',
  quit: false,
} as Habit;
const done = (date: string) => ({ habitId: 'run', date, done: true, skipped: false });
const show = (item: Partial<Habit> = {}, completions: object[] = []) => {
  jest.mocked(useHabits).mockReturnValue({ data: [{ ...habit, ...item }] } as never);
  jest.mocked(useCompletions).mockReturnValue({ data: completions } as never);
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useSetCompletion).mockReturnValue({ mutate: run.check } as never);
  jest.mocked(useSetAmount).mockReturnValue({ mutate: run.amount } as never);
  jest.mocked(useSetSkipped).mockReturnValue({ mutate: run.skip } as never);
  jest.mocked(useArchiveHabit).mockReturnValue({ mutate: run.archive } as never);
  jest.mocked(useRestoreHabit).mockReturnValue({ mutateAsync: jest.fn() } as never);
});

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const renderDetail = (id = 'run') =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <HabitsDetail id={id} />
    </SafeAreaProvider>,
  );

describe('HabitsDetail', () => {
  it('shows the streaks, the last 30 days and the days done', async () => {
    show({}, ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-10'].map(done));
    await renderDetail();

    expect(screen.getByLabelText('Current streak: 1 day')).toBeOnTheScreen();
    expect(screen.getByLabelText('Longest streak: 3 days')).toBeOnTheScreen();
    expect(screen.getByLabelText('Last 30 days: 44%')).toBeOnTheScreen();
    expect(screen.getByLabelText('Days done: 4')).toBeOnTheScreen();
    expect(screen.queryByTestId('habits-detail-week')).not.toBeOnTheScreen();
  });

  it('fixes a past day from the calendar, and leaves the future alone', async () => {
    show({}, [done('2026-11-10')]);
    await renderDetail();
    const user = userEvent.setup();

    await user.press(screen.getByTestId('habits-detail-day-2026-11-09'));
    expect(run.check).toHaveBeenLastCalledWith(
      { habitId: 'run', date: '2026-11-09', done: true },
      expect.anything(),
    );
    await user.press(screen.getByTestId('habits-detail-day-2026-11-10'));
    expect(run.check).toHaveBeenLastCalledWith(
      { habitId: 'run', date: '2026-11-10', done: false },
      expect.anything(),
    );
    expect(screen.getByTestId('habits-detail-day-2026-11-12')).toBeDisabled();

    await user.press(screen.getByTestId('habits-detail-previous'));
    expect(screen.getByTestId('habits-detail-month')).toHaveTextContent('October 2026');
  });

  it('combines the amounts of a measured habit as it asks for (E8), and logs one', async () => {
    show({ unit: 'km', target: 5, aggregation: 'max' }, [
      { habitId: 'run', date: '2026-11-09', amount: 4 },
      { habitId: 'run', date: '2026-11-10', amount: 7 },
    ]);
    await renderDetail();
    const user = userEvent.setup();

    expect(screen.getByTestId('habits-detail-week')).toHaveTextContent(/7 km/);
    await user.press(screen.getByTestId('habits-detail-day-2026-11-09'));
    expect(screen.getByTestId('habits-amount-input').props.value).toBe('4');
    await user.press(screen.getByTestId('habits-amount-save'));
    expect(run.amount).toHaveBeenCalledWith(
      { habitId: 'run', date: '2026-11-09', amount: 4 },
      expect.anything(),
    );
  });

  it('skips today, and pauses for a week without touching a day that is done (E16)', async () => {
    show();
    const view = await renderDetail();
    const user = userEvent.setup();
    await user.press(screen.getByTestId('habits-detail-skip'));
    expect(run.skip).toHaveBeenLastCalledWith(
      { habitId: 'run', dates: ['2026-11-11'], skipped: true },
      expect.anything(),
    );
    await view.unmount();

    show({}, [done('2026-11-11')]);
    await renderDetail();
    expect(screen.queryByTestId('habits-detail-skip')).not.toBeOnTheScreen();
    await user.press(screen.getByTestId('habits-detail-pause'));
    expect(run.skip).toHaveBeenLastCalledWith(
      {
        habitId: 'run',
        dates: ['2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17'],
        skipped: true,
      },
      expect.anything(),
    );
  });

  it('resumes a paused habit from today on, and keeps the days already skipped', async () => {
    const skipped = (date: string) => ({ habitId: 'run', date, done: false, skipped: true });
    show({}, ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'].map(skipped));
    await renderDetail();

    await userEvent.setup().press(screen.getByTestId('habits-detail-resume'));
    expect(run.skip).toHaveBeenCalledWith(
      { habitId: 'run', dates: ['2026-11-11', '2026-11-12', '2026-11-13'], skipped: false },
      expect.anything(),
    );
  });

  it('opens Edit, and archives back to the list', async () => {
    run.archive.mockImplementation((_id, options) => options.onSuccess());
    show();
    await renderDetail();
    const user = userEvent.setup();

    await user.press(screen.getByTestId('habits-detail-edit'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/habits/[id]', params: { id: 'run' } });
    await user.press(screen.getByTestId('habits-detail-archive'));
    expect(run.archive).toHaveBeenCalledWith('run', expect.anything());
    expect(router.dismissTo).toHaveBeenCalledWith('/habits');
  });

  it('says so when the habit is gone, and shows loading and errors', async () => {
    show();
    const gone = await renderDetail('other');
    expect(screen.getByTestId('habits-detail-missing')).toBeOnTheScreen();
    await gone.unmount();

    jest.mocked(useHabits).mockReturnValue({ data: undefined } as never);
    const loading = await renderDetail();
    expect(screen.getByTestId('habits-detail-loading')).toBeOnTheScreen();
    await loading.unmount();

    const refetch = jest.fn();
    jest
      .mocked(useHabits)
      .mockReturnValue({ data: undefined, isError: true, error: new Error('x'), refetch } as never);
    await renderDetail();
    await userEvent.setup().press(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalled();
  });
});
