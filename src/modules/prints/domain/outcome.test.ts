import {
  chosenReason,
  doubtLine,
  problemLine,
  recordOf,
  settledLine,
  statusLabel,
} from './outcome';

const said = '2026-12-29T09:00:00.000Z';
const clear = { problem: null, doubt: null, settledAt: null, hiveSaid: null };

it('says that Hive is looking for a print it lost track of', () => {
  expect(statusLabel({ status: 'printing', doubt: null })).toBe('Printing');
  expect(statusLabel({ status: 'printing', doubt: 'no-answer' })).toBe('Asking the printer');
  expect(statusLabel({ status: 'completed', doubt: 'forgotten' })).toBe('Printed');
});

it('says what to do about a problem of the printer, and only the reason once the user judged it', () => {
  expect(problemLine({ problem: 'paper-jam', settledAt: null })).toMatch(/Switch the printer off/);
  expect(problemLine({ problem: 'paper-jam', settledAt: said })).toBe('Paper jam');
  expect(problemLine({ problem: 'colors', settledAt: said })).toBe('Wrong colors');
  expect(problemLine({ problem: 'from-a-newer-hive', settledAt: said })).toBe('Something else');
  expect(problemLine({ problem: null, settledAt: said })).toBeNull();
});

it('names the true cause, and blames nothing for a print from before causes were kept', () => {
  expect(doubtLine({ status: 'unknown', doubt: 'forgotten' })).toMatch(/no longer knows/);
  expect(doubtLine({ status: 'unknown', doubt: null })).toBe('Hive lost track of this print.');
  expect(doubtLine({ status: 'printing', doubt: 'closed' })).toMatch(/Hive was closed/);
  expect(doubtLine({ status: 'printing', doubt: null })).toBeNull();
  expect(doubtLine({ status: 'completed', doubt: 'forgotten' })).toBeNull();
});

it('says what the user corrected', () => {
  expect(settledLine({ ...clear, status: 'completed' })).toBeNull();
  const settled = { ...clear, status: 'completed' as const, settledAt: said };
  expect(settledLine({ ...settled, hiveSaid: 'unknown' })).toBe(
    'You said so. Hive had “Check the printer”.',
  );
  expect(settledLine({ ...settled, hiveSaid: 'completed' })).toBe('You said so.');
});

it('offers only reasons the user can choose', () => {
  expect(chosenReason('no-ribbon')).toBe('no-ribbon');
  expect(chosenReason('cover-open')).toBeNull();
  expect(chosenReason(null)).toBeNull();
});

it('counts what went wrong, the most common first', () => {
  const failed = (problem: string | null) => ({ ...clear, status: 'failed' as const, problem });
  const record = recordOf([
    { ...clear, status: 'completed' },
    { ...clear, status: 'completed', doubt: 'no-end' },
    failed('paper-jam'),
    failed('colors'),
    failed('colors'),
    failed('from-a-newer-hive'),
    failed(null),
    { ...clear, status: 'unknown', doubt: 'forgotten' },
    { ...clear, status: 'unknown', doubt: 'forgotten' },
    { ...clear, status: 'unknown' },
    // Neither says anything about how prints go.
    { ...clear, status: 'canceled' },
    { ...clear, status: 'printing', doubt: 'closed' },
  ]);

  expect(record).toMatchObject({ printed: 2, ended: 7, open: 3 });
  expect(record.reasons.map(({ label, count }) => [label, count])).toEqual([
    ['Wrong colors', 2],
    ['Paper jam', 1],
    ['Something else', 1],
    ['No reason given', 1],
  ]);
  expect(record.doubts.map(({ label, count }) => [label, count])).toEqual([
    ['The printer forgot the print', 2],
    ['The end was never reported', 1],
    ['Not recorded', 1],
  ]);
});
