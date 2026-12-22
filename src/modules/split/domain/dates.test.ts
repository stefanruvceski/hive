import { addDays, addMonths, isIsoDate, isoToDate, monthLabel, shortDay } from './dates';

describe('dates', () => {
  it('accepts only real days', () => {
    expect(isIsoDate('2026-02-28')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('26-2-1')).toBe(false);
  });

  it('reads a day at local noon', () => {
    const d = isoToDate('2026-12-05');
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 11, 5, 12]);
  });

  it('labels months and days', () => {
    expect(monthLabel('2026-12')).toBe('December 2026');
    expect(shortDay('2026-03-07')).toBe('Mar 7');
  });

  it('steps over days, months and years, keeping to the end of a shorter month', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addMonths('2026-12-31', 2)).toBe('2027-02-28');
    expect(addMonths('2026-01-15', 12)).toBe('2027-01-15');
  });
});
