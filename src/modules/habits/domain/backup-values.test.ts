import { buildBackup, maxBackupBytes, parseBackup } from './backup';

const habit = {
  id: 'run',
  name: 'Run',
  emoji: '🏃',
  timeOfDay: 'morning' as const,
  position: 0,
  createdAt: '2026-10-01',
  archivedAt: null,
  color: null,
  scheduleType: 'daily' as const,
  scheduleDays: null,
  scheduleTimes: null,
  unit: null,
  target: null,
  aggregation: 'sum' as const,
  quit: false,
  reminderTime: '08:00',
};
const completion = { habitId: 'run', date: '2026-11-02', amount: null, done: true, skipped: false };
const file = (over: object = {}) =>
  JSON.stringify({
    ...buildBackup(
      { habits: [habit], completions: [completion], todos: [], mood: [], reminders: [] },
      new Date('2026-11-03T10:00:00Z'),
    ),
    ...over,
  });

describe('dates in a backup', () => {
  it.each(['yesterday', '2026-02-30', '2026-1-1', ''])('refuses %j as a day', (date) => {
    expect(parseBackup(file({ completions: [{ ...completion, date }] })).ok).toBe(false);
    expect(parseBackup(file({ habits: [{ ...habit, createdAt: date }] })).ok).toBe(false);
  });

  it('refuses a reminder time that is not one', () => {
    expect(parseBackup(file({ habits: [{ ...habit, reminderTime: '25:00' }] })).ok).toBe(false);
  });
});

describe('a file from before outcomes, skipped days and reminder times', () => {
  it('is read, with what the missing columns mean', () => {
    const { reminderTime: _time, ...oldHabit } = habit;
    const oldRow = { habitId: 'run', date: '2026-11-02', amount: null };
    const result = parseBackup(file({ version: 1, habits: [oldHabit], completions: [oldRow] }));
    expect(result).toMatchObject({
      ok: true,
      backup: {
        habits: [{ ...oldHabit, reminderTime: null }],
        completions: [{ ...oldRow, done: null, skipped: false }],
      },
    });
  });
});

describe('a file that is far too large', () => {
  it('is refused before it is read', () => {
    const result = parseBackup(' '.repeat(maxBackupBytes + 1));
    expect(!result.ok && result.reason).toMatch(/too large/);
  });
});
