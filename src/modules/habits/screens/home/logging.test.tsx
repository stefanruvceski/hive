import { act, render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { HabitsHome } from './index';
import * as queries from '../../data/queries';
import { useReorder } from '../../data/reorder-queries';
import * as todoQueries from '../../data/todo-queries';
import type { Todo } from '../../domain/todos';

jest.mock('../../data/queries');
jest.mock('../../data/reorder-queries');
jest.mock('../../data/todo-queries');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
// Tuesday 3 November 2026.
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-11-03' }));

const mutate = {
  check: jest.fn(),
  amount: jest.fn(),
  archive: jest.fn(),
  add: jest.fn(),
  toggle: jest.fn(),
  move: jest.fn(),
  update: jest.fn(),
  putBack: jest.fn(),
};
const succeed = (_: unknown, options?: { onSuccess?: () => void }) => options?.onSuccess?.();

const habit = (id: string, extra: Partial<queries.Habit> = {}) =>
  ({
    id,
    name: id,
    emoji: '🎯',
    timeOfDay: 'morning',
    position: 0,
    createdAt: '2026-10-01',
    scheduleType: 'daily',
    scheduleDays: null,
    scheduleTimes: null,
    unit: null,
    target: null,
    quit: false,
    ...extra,
  }) as queries.Habit;

const todo = (id: string, extra: Partial<Todo> = {}): Todo => ({
  id,
  title: `Task ${id}`,
  date: '2026-11-03',
  timeOfDay: 'anytime',
  done: false,
  doneAt: null,
  position: 5,
  createdAt: '2026-11-03',
  ...extra,
});

const refetchTodos = jest.fn();
const show = (habits: queries.Habit[], todos: Todo[] = [], completions: object[] = []) => {
  jest.mocked(queries.useHabits).mockReturnValue({ data: habits } as never);
  jest.mocked(queries.useCompletions).mockReturnValue({ data: completions } as never);
  jest.mocked(todoQueries.useTodos).mockReturnValue({ data: todos } as never);
};

beforeEach(() => {
  jest.clearAllMocks();
  const mutation = (run: jest.Mock) => ({ mutate: run, mutateAsync: jest.fn() }) as never;
  jest.mocked(queries.useArchivedHabits).mockReturnValue({ data: [] } as never);
  jest.mocked(queries.useSetCompletion).mockReturnValue(mutation(mutate.check));
  jest.mocked(queries.useSetAmount).mockReturnValue(mutation(mutate.amount));
  jest.mocked(queries.useArchiveHabit).mockReturnValue(mutation(mutate.archive));
  jest.mocked(queries.useRestoreHabit).mockReturnValue(mutation(jest.fn()));
  jest.mocked(queries.useCreateHabit).mockReturnValue(mutation(jest.fn()));
  jest.mocked(useReorder).mockReturnValue(mutation(jest.fn()));
  jest.mocked(todoQueries.useAddTodo).mockReturnValue(mutation(mutate.add));
  jest.mocked(todoQueries.useToggleTodo).mockReturnValue(mutation(mutate.toggle));
  jest.mocked(todoQueries.useDeleteTodo).mockReturnValue(mutation(jest.fn()));
  jest.mocked(todoQueries.useMoveTodo).mockReturnValue(mutation(mutate.move));
  jest.mocked(todoQueries.useUpdateTodo).mockReturnValue(mutation(mutate.update));
  jest.mocked(todoQueries.useRestoreTodos).mockReturnValue(mutation(mutate.putBack));
});

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const ui = () => (
  <SafeAreaProvider initialMetrics={metrics}>
    <HabitsHome />
  </SafeAreaProvider>
);

describe('HabitsHome rows', () => {
  it('opens a habit from its row (E3)', async () => {
    show([habit('run')]);
    await render(ui());

    await userEvent.setup().press(screen.getByTestId('habits-item-text-run'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/habits/details/[id]',
      params: { id: 'run' },
    });
  });

  it('says how much of the day is done (E20)', async () => {
    show(
      [habit('run'), habit('read')],
      [todo('a')],
      [{ habitId: 'run', date: '2026-11-03', done: true }],
    );
    await render(ui());

    expect(screen.getByTestId('habits-progress')).toHaveTextContent('1 of 3 done');
  });

  it('gives the second of two archives its own time to be undone (C1)', async () => {
    jest.useFakeTimers();
    mutate.archive.mockImplementation(succeed);
    show([habit('run'), habit('read')]);
    await render(ui());
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const archive = (id: string) =>
      user.press(screen.getByTestId(`habits-swipe-${id}-archive`, { includeHiddenElements: true }));

    await archive('run');
    await act(() => jest.advanceTimersByTime(3500));
    await archive('read');
    await act(() => jest.advanceTimersByTime(3500));
    expect(screen.getByTestId('habits-undo')).toBeOnTheScreen();
    jest.useRealTimers();
  });
});

describe('HabitsHome past days (E13)', () => {
  it('logs yesterday from the day strip, and goes back to today', async () => {
    show([habit('run')], [todo('a')]);
    await render(ui());
    const user = userEvent.setup();

    await user.press(screen.getByTestId('habits-day-2026-11-02'));
    expect(screen.getByTestId('habits-day-2026-11-02')).toBeChecked();
    // To-dos are for today: a past day only shows habits.
    expect(screen.queryByTestId('habits-todo-a')).not.toBeOnTheScreen();
    await user.press(screen.getByRole('checkbox', { name: 'Done yesterday: run' }));
    expect(mutate.check).toHaveBeenCalledWith(
      { habitId: 'run', date: '2026-11-02', done: true },
      expect.anything(),
    );

    await user.press(screen.getByTestId('habits-day-today'));
    expect(screen.getByTestId('habits-todo-a')).toBeOnTheScreen();
  });
});

describe('HabitsHome to-dos for another day (E14)', () => {
  it('adds one for tomorrow, and says where it went', async () => {
    mutate.add.mockImplementation(succeed);
    show([habit('run')]);
    await render(ui());
    const user = userEvent.setup();

    await user.type(screen.getByTestId('habits-todo-add-input'), 'Post office');
    await user.press(screen.getByTestId('habits-todo-add-day-tomorrow'));
    await user.press(screen.getByTestId('habits-todo-add-submit'));
    expect(mutate.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Post office', date: '2026-11-04' }),
      expect.anything(),
    );
    expect(screen.getByTestId('habits-undo-message')).toHaveTextContent(/^Added for /);
  });

  it('moves all overdue ones to today at once, and Undo puts their days back', async () => {
    mutate.move.mockImplementation(succeed);
    const overdue = [todo('a', { date: '2026-10-30' }), todo('b', { date: '2026-11-01' })];
    show([habit('run')], overdue);
    await render(ui());
    const user = userEvent.setup();

    await user.press(screen.getByTestId('habits-overdue-move-all'));
    expect(mutate.move).toHaveBeenCalledWith(
      { ids: ['a', 'b'], date: '2026-11-03' },
      expect.anything(),
    );
    await user.press(screen.getByTestId('habits-undo'));
    expect(mutate.putBack).toHaveBeenCalledWith(overdue, expect.anything());
  });

  it('puts an overdue one off to tomorrow', async () => {
    show([habit('run')], [todo('a', { date: '2026-10-30' })]);
    await render(ui());

    await userEvent.setup().press(screen.getByTestId('habits-overdue-a-tomorrow'));
    expect(mutate.move).toHaveBeenCalledWith({ id: 'a', date: '2026-11-04' }, expect.anything());
  });

  it('can undo "Done" on an overdue one (E7)', async () => {
    mutate.toggle.mockImplementation(succeed);
    const old = todo('a', { date: '2026-10-30' });
    show([habit('run')], [old]);
    await render(ui());
    const user = userEvent.setup();

    await user.press(screen.getByTestId('habits-overdue-a-done'));
    await user.press(screen.getByTestId('habits-undo'));
    expect(mutate.putBack).toHaveBeenCalledWith([old], expect.anything());
  });

  it('folds the ones for later away, and moves one to another day in its sheet', async () => {
    show([habit('run')], [todo('a', { date: '2026-11-04' })]);
    await render(ui());
    const user = userEvent.setup();

    expect(screen.queryByText('Task a')).not.toBeOnTheScreen();
    await user.press(screen.getByTestId('habits-later'));
    await user.press(screen.getByTestId('habits-later-a-edit'));
    await user.press(screen.getByTestId('habits-todo-edit-day-today'));
    await user.press(screen.getByTestId('habits-todo-edit-save'));
    expect(mutate.update).toHaveBeenCalledWith(
      { id: 'a', title: 'Task a', timeOfDay: 'anytime', date: '2026-11-03' },
      expect.anything(),
    );
  });
});

it('says when the to-dos cannot be read, and reads them again (E19)', async () => {
  show([habit('run')]);
  jest
    .mocked(todoQueries.useTodos)
    .mockReturnValue({ isError: true, error: new Error('x'), refetch: refetchTodos } as never);
  await render(ui());

  expect(screen.getByTestId('habits-item-run')).toBeOnTheScreen();
  await userEvent.setup().press(screen.getByTestId('habits-todos-retry'));
  expect(refetchTodos).toHaveBeenCalled();
});
