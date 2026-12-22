import {
  describeRule,
  initialCursor,
  isStopped,
  missingOccurrences,
  nextOccurrence,
  occurrences,
  type RuleLike,
  upcoming,
} from './recurring';

const rule = (extra: Partial<RuleLike>): RuleLike => ({
  frequency: 'monthly',
  day: 5,
  startDate: '2026-01-01',
  endDate: null,
  ...extra,
});

describe('occurrences of the longer schedules (F20)', () => {
  it('keeps a two-weekly rule on its rhythm whatever range is asked for', () => {
    // 5 January 2026 is a Monday.
    const biweekly = rule({ frequency: 'fortnightly', day: 1, startDate: '2026-01-01' });
    expect(occurrences(biweekly, '2026-01-01', '2026-02-10')).toEqual([
      '2026-01-05',
      '2026-01-19',
      '2026-02-02',
    ]);
    expect(occurrences(biweekly, '2026-01-13', '2026-01-26')).toEqual(['2026-01-19']);
  });

  it('steps by three and twelve months, clamping to the end of the month', () => {
    const quarterly = rule({ frequency: 'quarterly', day: 31, startDate: '2026-01-31' });
    expect(occurrences(quarterly, '2026-01-01', '2026-12-31')).toEqual([
      '2026-01-31',
      '2026-04-30',
      '2026-07-31',
      '2026-10-31',
    ]);
    const yearly = rule({ frequency: 'yearly', day: 29, startDate: '2028-02-29' });
    expect(occurrences(yearly, '2028-01-01', '2030-12-31')).toEqual([
      '2028-02-29',
      '2029-02-28',
      '2030-02-28',
    ]);
  });
});

describe('the cursor (A2)', () => {
  it('never looks at days up to it again', () => {
    const handled = rule({ generatedThrough: '2026-02-10' });
    expect(missingOccurrences(handled, new Set(), '2026-03-31')).toEqual(['2026-03-05']);
  });

  it('starts before the start, or yesterday when the past is skipped or still to come', () => {
    expect(initialCursor('2026-01-01', '2026-03-31', false)).toBe('2025-12-31');
    expect(initialCursor('2026-01-01', '2026-03-31', true)).toBe('2026-03-30');
    expect(initialCursor('2026-06-01', '2026-03-31', false)).toBe('2026-03-30');
  });
});

it('knows when a rule is next due, and that a stopped one is not', () => {
  expect(nextOccurrence(rule({}), '2026-03-05')).toBe('2026-04-05');
  expect(nextOccurrence(rule({ endDate: '2026-03-20' }), '2026-03-05')).toBeNull();
  const yearly = rule({ frequency: 'yearly', day: 1, startDate: '2026-01-02' });
  expect(nextOccurrence(yearly, '2026-02-01')).toBe('2027-02-01');
});

it('is stopped from the day it was stopped on (F8)', () => {
  expect(isStopped({ endDate: '2026-03-31' }, '2026-03-31')).toBe(true);
  expect(isStopped({ endDate: '2026-04-01' }, '2026-03-31')).toBe(false);
  expect(isStopped({ endDate: null }, '2026-03-31')).toBe(false);
});

it('puts every schedule in words', () => {
  expect(describeRule(rule({}))).toBe('Monthly on day 5');
  expect(describeRule(rule({ frequency: 'weekly', day: 7 }))).toBe('Every Sunday');
  expect(describeRule(rule({ frequency: 'fortnightly', day: 1 }))).toBe('Every other Monday');
  expect(describeRule(rule({ frequency: 'quarterly' }))).toBe('Every 3 months on day 5');
  expect(describeRule(rule({ frequency: 'yearly', startDate: '2026-02-20' }))).toBe(
    'Yearly on 5 Mar',
  );
});

it('lists what is coming up, soonest first, without today', () => {
  const rent = rule({ day: 5 });
  const gym = rule({ frequency: 'weekly', day: 1 });
  expect(upcoming([rent, gym], '2026-03-02', '2026-03-10').map((due) => due.date)).toEqual([
    '2026-03-05',
    '2026-03-09',
  ]);
});
