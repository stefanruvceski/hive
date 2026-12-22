import { habitStats, pausedUntil, type StatsHabit } from './habit-stats';

// Wednesday 11 November 2026.
const today = '2026-11-11';
const habit: StatsHabit = { id: 'run', createdAt: '2026-11-02' };
const on = (...dates: string[]) =>
  dates.map((date) => ({ habitId: 'run', date, done: true, skipped: false }));

describe('habitStats', () => {
  it('counts the streaks, the total and the share of the days since the habit was added', () => {
    const rows = on('2026-11-02', '2026-11-03', '2026-11-04', '2026-11-09', '2026-11-10');
    const stats = habitStats(habit, rows, today);

    expect(stats.current).toEqual({ value: 2, unit: 'day' });
    expect(stats.longest).toEqual({ value: 3, unit: 'day' });
    expect(stats.total).toBe(5);
    // 2–10 November: nine days asked; today is still open.
    expect(stats.rate).toBeCloseTo(5 / 9);
  });

  it('ignores the days of other habits', () => {
    const stats = habitStats(habit, [{ habitId: 'read', date: today, done: true }], today);
    expect(stats.total).toBe(0);
  });

  it('has no rate before anything was asked for', () => {
    expect(habitStats({ ...habit, createdAt: today }, [], today).rate).toBeNull();
  });

  it('combines the amounts of the week and the month the way the habit asks for', () => {
    const rows = [
      { habitId: 'run', date: '2026-11-03', amount: 9 },
      { habitId: 'run', date: '2026-11-09', amount: 4 },
      { habitId: 'run', date: '2026-11-10', amount: 2 },
    ];
    const km = { ...habit, unit: 'km', target: 3 };
    expect(habitStats({ ...km, aggregation: 'sum' }, rows, today).amounts).toEqual({
      week: 6,
      month: 15,
    });
    expect(habitStats({ ...km, aggregation: 'max' }, rows, today).amounts).toEqual({
      week: 4,
      month: 9,
    });
    expect(habitStats(habit, rows, today).amounts).toBeNull();
  });
});

describe('pausedUntil', () => {
  it('is the last of the skipped days in a row after today', () => {
    expect(pausedUntil(new Set([today, '2026-11-12', '2026-11-13']), today)).toBe('2026-11-13');
  });

  it('is nothing when only today is skipped', () => {
    expect(pausedUntil(new Set([today]), today)).toBeNull();
  });
});
