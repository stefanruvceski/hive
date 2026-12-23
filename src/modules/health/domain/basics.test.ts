import {
  addDays,
  dateShort,
  dayName,
  daysBetween,
  daysOfMonth,
  mondayOf,
  shiftMonth,
  weekdayOf,
  weekRange,
} from './days';
import { formatDistance, formatDuration, formatHours, formatNumber, formatSigned } from './numbers';
import { defaultPrefs, orderedSections, readPrefs, visibleSections, weekSections } from './prefs';

describe('days', () => {
  it('counts across months, years and clock changes', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(daysBetween('2026-02-27', '2026-03-01')).toBe(2);
    expect(daysOfMonth('2028-02')).toHaveLength(29);
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });

  it('starts weeks on Monday', () => {
    expect(weekdayOf('2026-12-23')).toBe(3);
    expect(weekdayOf('2026-12-27')).toBe(7);
    expect(mondayOf('2026-12-27')).toBe('2026-12-21');
    expect(mondayOf('2026-12-21')).toBe('2026-12-21');
    expect(weekdayOf('1969-12-29')).toBe(1);
  });

  it('names days for people', () => {
    expect(dayName('2026-12-22', '2026-12-23')).toBe('Yesterday');
    expect(dayName('2026-12-20', '2026-12-23')).toBe('Sunday');
    expect(dayName('2026-12-01', '2026-12-23')).toBe('Tue 1 Dec');
    expect(dateShort('2026-10-31')).toBe('31 Oct');
    expect(weekRange('2026-10-26')).toBe('26 Oct – 1 Nov');
    expect(weekRange('2026-10-05')).toBe('5 – 11 Oct');
  });
});

describe('numbers', () => {
  it('follows the number format of the app', () => {
    expect(formatNumber(12345.6, 1)).toBe('12.345,6');
    expect(formatNumber(-3.2)).toBe('−3');
    expect(formatNumber(-0.2)).toBe('0');
    expect(formatSigned(1.25, 'kg')).toBe('+1,3 kg');
    expect(formatSigned(0, 'kg')).toBe('0 kg');
  });

  it('writes times and distances', () => {
    expect(formatDuration(3730)).toBe('1:02:10');
    expect(formatDuration(59.6)).toBe('1:00');
    expect(formatHours(27_120)).toBe('7h 32m');
    expect(formatHours(28_790)).toBe('8h 0m');
    expect(formatDistance(850)).toBe('850 m');
    expect(formatDistance(5240)).toBe('5,24 km');
  });
});

describe('preferences', () => {
  it('keeps the defaults for what is missing or damaged', () => {
    const prefs = readPrefs([
      { key: 'targets', value: { runHrHigh: 150 } },
      { key: 'bells', value: 'heavy' },
      {
        key: 'rings',
        value: [
          { kind: 'steps', amount: 6000 },
          { kind: 'gone', amount: 1 },
        ],
      },
      { key: 'restSeconds', value: 120 },
      { key: 'unknown', value: 1 },
    ]);
    expect(prefs.targets).toEqual({ ...defaultPrefs.targets, runHrHigh: 150 });
    expect(prefs.bells).toEqual(defaultPrefs.bells);
    expect(prefs.rings).toEqual([{ kind: 'steps', amount: 6000 }]);
    expect(prefs.restSeconds).toBe(120);
  });

  it('puts sections added later at their usual place', () => {
    const layout = { order: ['goals', 'today', 'week'] as const, hidden: ['today'] as const };
    const order = orderedSections({ order: [...layout.order], hidden: [] }, weekSections);
    expect(order).toHaveLength(Object.keys(weekSections).length);
    expect(order.indexOf('goals')).toBeLessThan(order.indexOf('today'));
    expect(order[order.indexOf('today') + 1]).toBe('rings');
    expect(order[order.indexOf('goals') + 1]).toBe('coachWeek');
    expect(
      visibleSections({ order: [...layout.order], hidden: [...layout.hidden] }, weekSections),
    ).not.toContain('today');
  });
});
