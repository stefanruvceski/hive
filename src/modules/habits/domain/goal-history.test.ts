import {
  amountFractions,
  amountOfTarget,
  amountStep,
  countingCompletions,
  formatAmount,
  goalProblem,
  isValidGoal,
  nextAmount,
  quickAmounts,
  shortAmount,
  skippedDatesFor,
} from './goal';

describe('a goal changed after days were logged', () => {
  const rows = [
    { habitId: 'water', date: '2026-11-01', amount: 6, done: true },
    { habitId: 'water', date: '2026-11-02', amount: 9, done: false },
    { habitId: 'water', date: '2026-11-03', amount: 9 },
  ];

  it('keeps the outcome stored that day, and judges older rows by the goal of today', () => {
    const habit = { id: 'water', target: 8 };
    expect(countingCompletions([habit], rows).map((row) => row.date)).toEqual([
      '2026-11-01',
      '2026-11-03',
    ]);
  });

  it('keeps the outcome when the habit is no longer measured, or became one to quit', () => {
    const plain = { id: 'water', target: null };
    const quit = { id: 'water', target: 2, quit: true };
    expect(countingCompletions([plain], rows)).toHaveLength(2);
    expect(countingCompletions([quit], rows).map((row) => row.date)).toEqual(['2026-11-01']);
  });

  it('shows a day that missed its goal as not quite full, whatever the goal is now', () => {
    const fractions = amountFractions(8, rows);
    expect(fractions.get('2026-11-01')).toBe(1);
    expect(fractions.get('2026-11-02')).toBeLessThan(1);
  });
});

describe('skipped days', () => {
  const rows = [
    { habitId: 'run', date: '2026-11-01', skipped: true },
    { habitId: 'run', date: '2026-11-02', skipped: false },
  ];

  it('are not done', () => {
    expect(countingCompletions([{ id: 'run' }], rows).map((row) => row.date)).toEqual([
      '2026-11-02',
    ]);
    expect([...(skippedDatesFor(rows).get('run') ?? [])]).toEqual(['2026-11-01']);
    expect(amountFractions(1, rows).has('2026-11-01')).toBe(false);
  });
});

describe('a limit of 0', () => {
  const goal = (target: number, unit = '') => ({ target, unit, aggregation: 'sum' as const });

  it('is a goal for a habit to quit once it has a unit', () => {
    expect(isValidGoal(goal(0, 'cigarettes'), true)).toBe(true);
    expect(isValidGoal(goal(0), true)).toBe(false);
    expect(isValidGoal(goal(0, 'cigarettes'))).toBe(false);
  });

  it('says what is missing', () => {
    expect(goalProblem(goal(0))).toBe('Enter a daily target above 0.');
    expect(goalProblem(goal(0), true)).toMatch(/unit/);
    expect(goalProblem(goal(-1), true)).toMatch(/0 or more/);
    expect(goalProblem(goal(8))).toBeNull();
  });
});

describe('logging by steps', () => {
  it('scales the step to the target', () => {
    expect([8, 30, 60, 2000, 10_000].map(amountStep)).toEqual([1, 5, 10, 250, 1000]);
    expect(amountStep(0)).toBe(1);
  });

  it('adds one step per tap, without rounding noise', () => {
    expect(nextAmount({ target: 8 }, undefined)).toBe(1);
    expect(nextAmount({ target: 0.5 }, 0.2)).toBe(0.3);
    expect(nextAmount({ target: 2, quit: true }, 2)).toBe(2.5);
  });

  it('offers a few steps and the rest, never past the target', () => {
    expect(quickAmounts(8, 0)).toEqual([
      { label: '+2', amount: 2 },
      { label: '+5', amount: 5 },
      { label: 'All 8', amount: 8 },
    ]);
    expect(quickAmounts(8, 7)).toEqual([{ label: 'All 8', amount: 8 }]);
    expect(quickAmounts(8, 9).map((quick) => quick.label)).toEqual(['+2', '+5']);
    expect(quickAmounts(5, 0, true).map((quick) => quick.label)).toEqual(['+2', '+5']);
  });
});

describe('amounts in the Serbian number format', () => {
  it('uses a decimal comma and separates big numbers', () => {
    expect(formatAmount(2.5, 'L')).toBe('2,5 L');
    expect(formatAmount(12_000, 'steps')).toBe('12.000 steps');
    expect(shortAmount(1250)).toBe('1,3k');
  });

  it('writes the amount against the goal', () => {
    expect(amountOfTarget(3, { target: 8, unit: 'glasses' })).toBe('3 of 8 glasses');
    expect(amountOfTarget(undefined, { target: 8, unit: 'glasses' })).toBe('0 of 8 glasses');
    expect(amountOfTarget(2, { target: 5, unit: 'cigarettes', quit: true })).toBe(
      '2 cigarettes · limit 5',
    );
    expect(amountOfTarget(undefined, { target: 5, unit: 'cigarettes', quit: true })).toBe(
      'Not logged · limit 5 cigarettes',
    );
  });
});
