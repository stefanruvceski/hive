import { buildDayList, dayName, progressText } from './day-list';
import type { Todo } from './todos';

// Thursday 5 November 2026.
const today = '2026-11-05';
const habit = (id: string, position: number, extra = {}) => ({
  id,
  timeOfDay: 'morning' as const,
  position,
  ...extra,
});
const todo = (id: string, extra: Partial<Todo> = {}): Todo => ({
  id,
  title: id,
  date: today,
  timeOfDay: 'morning',
  done: false,
  doneAt: null,
  position: 0,
  createdAt: today,
  ...extra,
});
const list = (over: Partial<Parameters<typeof buildDayList>[0]>) =>
  buildDayList({ habits: [], completions: [], todos: [], today, date: today, ...over });

describe('buildDayList', () => {
  it('puts habits and to-dos of a part in one order, and counts both', () => {
    const day = list({
      habits: [habit('run', 0), habit('read', 2)],
      completions: [{ habitId: 'run', date: today }],
      todos: [todo('milk', { position: 1 })],
    });
    expect(
      day.parts[0]?.items.map((item) => (item.kind === 'todo' ? item.todo.id : item.view.habit.id)),
    ).toEqual(['run', 'milk', 'read']);
    expect(day.parts).toHaveLength(4);
    expect(day.progress).toEqual({ done: 1, total: 3 });
  });

  it('moves a finished week and a skipped habit out of the day', () => {
    const day = list({
      habits: [habit('gym', 0, { scheduleType: 'weekly', scheduleTimes: 2 }), habit('run', 1)],
      completions: [
        { habitId: 'gym', date: '2026-11-02' },
        { habitId: 'gym', date: '2026-11-03' },
        { habitId: 'run', date: today, skipped: true },
      ],
    });
    expect(day.notDue.map((view) => [view.habit.id, view.note])).toEqual([
      ['gym', '2 of 2 this week'],
      ['run', 'Skipped'],
    ]);
    expect(day.progress).toEqual({ done: 0, total: 0 });
  });

  it('shows a past day with its own checks and amounts, the streak of today, and no to-dos', () => {
    const day = list({
      date: '2026-11-04',
      habits: [habit('water', 0, { target: 8, unit: 'glasses' })],
      completions: [
        { habitId: 'water', date: '2026-11-04', amount: 9 },
        { habitId: 'water', date: today, amount: 2 },
      ],
      todos: [
        todo('old', { date: '2026-11-04', done: true }),
        todo('late', { date: '2026-11-01' }),
      ],
    });
    const [item] = day.parts[0]?.items ?? [];
    expect(item).toMatchObject({
      kind: 'habit',
      view: { done: true, amount: 9, streak: 1, note: '9 of 8 glasses' },
    });
    expect(day.parts[0]?.items).toHaveLength(1);
    expect(day.overdue).toEqual([]);
    expect(day.progress).toEqual({ done: 1, total: 1 });
  });

  it('separates overdue and later to-dos from the day', () => {
    const day = list({
      todos: [todo('late', { date: '2026-11-01' }), todo('later', { date: '2026-11-09' })],
    });
    expect(day.overdue.map((item) => item.id)).toEqual(['late']);
    expect(day.upcoming.map((item) => item.id)).toEqual(['later']);
    expect(day.progress.total).toBe(0);
  });
});

describe('progressText', () => {
  it.each([
    [0, 0, null],
    [4, 9, '4 of 9 done'],
    [9, 9, 'All 9 done'],
    [1, 1, 'All done'],
  ])('%i of %i', (done, total, text) => {
    expect(progressText({ done, total })).toBe(text);
  });
});

describe('dayName', () => {
  it('names the days of the strip', () => {
    expect(dayName(today, today)).toBe('today');
    expect(dayName('2026-11-04', today)).toBe('yesterday');
    expect(dayName('2026-10-31', '2026-11-01')).toBe('yesterday');
    expect(dayName('2026-11-02', today)).toBe('Monday');
  });
});
