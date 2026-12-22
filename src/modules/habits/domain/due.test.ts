import { completionRate, isDue, lastDays, longestStreakOf, streakOf } from './schedule';
import { countDoneToday, habitsHomeSummary } from './today';

const dates = (...list: string[]) => new Set(list);
const daily = { type: 'daily', days: [], times: 1 } as const;
const weekly3 = { type: 'weekly', days: [], times: 3 } as const;
const run = {
  id: 'run',
  name: 'Run',
  emoji: '🏃',
  timeOfDay: 'anytime' as const,
  position: 0,
  scheduleType: 'weekly' as const,
  scheduleTimes: 3,
};
const on = (...list: string[]) => list.map((date) => ({ habitId: 'run', date }));

// Monday 2 to Sunday 8 November 2026.
describe('a weekly habit that is done for the week', () => {
  const week = ['2026-11-02', '2026-11-03', '2026-11-04'];

  it('is not due on the days left, and due again next week', () => {
    expect(isDue(weekly3, '2026-11-05', dates(...week))).toBe(false);
    expect(isDue(weekly3, '2026-11-09', dates(...week))).toBe(true);
  });

  it('stays due on the day that completed it, but not on an extra day', () => {
    expect(isDue(weekly3, '2026-11-04', dates(...week))).toBe(true);
    expect(isDue(weekly3, '2026-11-05', dates(...week, '2026-11-05'))).toBe(false);
  });

  it('no longer keeps the day open', () => {
    expect(countDoneToday([run, { id: 'read' }], on(...week), '2026-11-05')).toEqual({
      done: 0,
      total: 1,
    });
    expect(countDoneToday([run], on(...week), '2026-11-04')).toEqual({ done: 1, total: 1 });
    expect(habitsHomeSummary([run], on(...week), '2026-11-05')).toMatchObject({
      kind: 'message',
      headline: 'All set',
    });
  });
});

describe('skipped days', () => {
  it('neither count nor break a streak of days', () => {
    const done = dates('2026-11-01', '2026-11-02', '2026-11-05');
    const skipped = dates('2026-11-03', '2026-11-04');
    expect(streakOf(daily, done, '2026-11-05').value).toBe(1);
    expect(streakOf(daily, done, '2026-11-05', skipped).value).toBe(3);
    expect(streakOf(daily, done, '2026-11-06', dates(...skipped, '2026-11-06')).value).toBe(3);
    expect(longestStreakOf(daily, done, skipped).value).toBe(3);
  });

  it('lower what a week asks for, and a week skipped whole says nothing', () => {
    const whole = ['02', '03', '04', '05', '06', '07', '08'].map((day) => `2026-11-${day}`);
    const done = dates('2026-10-26', '2026-10-27', '2026-10-28', '2026-11-09', '2026-11-10');
    const skipped = dates(...whole, '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14');
    // Next week: 4 days skipped, so 3 are left and only 2 are done.
    expect(streakOf(weekly3, done, '2026-11-15', skipped).value).toBe(1);
    expect(streakOf(weekly3, done, '2026-11-15', dates(...skipped, '2026-11-15')).value).toBe(2);
  });

  it('take the habit out of the day', () => {
    const rows = [{ habitId: 'read', date: '2026-11-05', skipped: true }];
    expect(countDoneToday([{ id: 'read' }], rows, '2026-11-05')).toEqual({ done: 0, total: 0 });
  });
});

describe('up next', () => {
  it('does not present a habit to quit as something to do', () => {
    const summary = habitsHomeSummary(
      [{ ...run, name: 'Smoking', quit: true, scheduleType: 'daily' }],
      [],
      '2026-11-05',
    );
    expect(summary.kind === 'progress' && summary.upNext[0]?.name).toBe('Avoid · Smoking');
  });
});

describe('completionRate', () => {
  const range = { from: '2026-11-01', to: '2026-11-05', today: '2026-11-05' };

  it('leaves an open today and skipped days out', () => {
    expect(completionRate(daily, dates('2026-11-01', '2026-11-02'), range)).toBe(0.5);
    expect(
      completionRate(daily, dates('2026-11-01', '2026-11-02'), range, dates('2026-11-03')),
    ).toBeCloseTo(2 / 3);
    expect(completionRate(daily, dates(), { ...range, from: '2026-11-05' })).toBeNull();
  });

  it('asks a weekly habit for its share of the days', () => {
    const month = { from: '2026-11-02', to: '2026-11-15', today: '2026-11-16' };
    expect(completionRate(weekly3, dates('2026-11-02', '2026-11-03', '2026-11-09'), month)).toBe(
      0.5,
    );
  });
});

describe('lastDays', () => {
  it('ends today and crosses a month', () => {
    expect(lastDays('2026-11-02', 4)).toEqual([
      '2026-10-30',
      '2026-10-31',
      '2026-11-01',
      '2026-11-02',
    ]);
  });
});
