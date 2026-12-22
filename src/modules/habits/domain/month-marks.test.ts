import { monthAmounts, monthDays, monthMarks } from './month';

const days = monthDays({ year: 2026, month: 11 }).slice(0, 7);
const daily = { type: 'daily' as const, days: [], times: 0 };

describe('monthMarks', () => {
  it('has one letter per day: done, skipped, open and future', () => {
    expect(
      monthMarks(days, {
        schedule: daily,
        done: new Set(['2026-11-01', '2026-11-03']),
        skipped: new Set(['2026-11-02']),
        today: '2026-11-04',
      }),
    ).toBe('dsdofff');
  });

  it('marks the days a habit is not asked for, unless it was done then', () => {
    // 1 November 2026 is a Sunday; the habit is for Mondays.
    expect(
      monthMarks(days, {
        schedule: { type: 'weekdays', days: [1], times: 0 },
        done: new Set(['2026-11-03']),
        today: '2026-11-07',
      }),
    ).toBe('xodxxxx');
  });
});

describe('monthAmounts', () => {
  it('joins the amounts of the days, and is empty for a habit without any', () => {
    expect(monthAmounts(days.slice(0, 3), new Map([['2026-11-02', 2.5]]))).toBe('|2.5|');
    expect(monthAmounts(days, undefined)).toBe('');
  });
});
