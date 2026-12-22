import { duePerDay, yearInsights } from './year';

const on = (habitId: string, ...dates: string[]) => dates.map((date) => ({ habitId, date }));

describe('a streak running on 1 January', () => {
  it('keeps the days before the year', () => {
    const result = yearInsights({
      year: 2026,
      habits: [{ id: 'run', name: 'Run' }],
      completions: on('run', '2025-12-30', '2025-12-31', '2026-01-01', '2026-01-02'),
      today: '2026-06-01',
    });
    expect(result.longestStreak).toEqual({ name: 'Run', length: 4 });
    expect(result.total).toBe(2);
  });

  it('is not shown when it ended before the year', () => {
    const result = yearInsights({
      year: 2026,
      habits: [{ id: 'run', name: 'Run' }],
      completions: on('run', '2025-12-01', '2025-12-02', '2025-12-03', '2026-02-02'),
      today: '2026-06-01',
    });
    expect(result.longestStreak).toEqual({ name: 'Run', length: 1 });
  });
});

describe('duePerDay', () => {
  it('counts a habit only while it existed, on its days', () => {
    const due = duePerDay({
      year: 2026,
      habits: [
        { id: 'old', name: 'Old', createdAt: '2025-01-01', archivedAt: '2026-03-01' },
        { id: 'new', name: 'New', createdAt: '2026-02-01' },
        {
          id: 'gym',
          name: 'Gym',
          createdAt: '2026-01-01',
          scheduleType: 'weekdays',
          scheduleDays: '1',
        },
      ],
      completions: on('new', '2026-01-20'),
      skipped: new Map([['new', new Set(['2026-04-01'])]]),
    });
    // Friday 2 January: only Old. Monday 5 January: Old and Gym.
    expect(due.get('2026-01-02')).toBe(1);
    expect(due.get('2026-01-05')).toBe(2);
    // New was done on 20 January, before the day it was added: it counts from there.
    expect(due.get('2026-01-20')).toBe(2);
    expect(due.get('2026-04-01')).toBeUndefined();
    expect(due.get('2026-04-02')).toBe(1);
  });

  it('counts a weekly habit only on the days it was done', () => {
    const due = duePerDay({
      year: 2026,
      habits: [{ id: 'run', name: 'Run', scheduleType: 'weekly', scheduleTimes: 2 }],
      completions: on('run', '2026-05-05'),
    });
    expect([...due]).toEqual([['2026-05-05', 1]]);
  });
});
