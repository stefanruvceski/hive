import { type Backup, backupFileName, backupVersion, buildBackup, parseBackup } from './backup';

const habit: Backup['habits'][number] = {
  id: 'run',
  name: 'Run',
  emoji: '🏃',
  timeOfDay: 'morning',
  position: 1,
  createdAt: '2026-10-01',
  archivedAt: null,
  color: null,
  scheduleType: 'daily',
  scheduleDays: null,
  scheduleTimes: null,
  unit: null,
  target: null,
  aggregation: 'sum',
  quit: false,
  reminderTime: null,
};
const tables: Pick<Backup, 'habits' | 'completions' | 'todos' | 'mood' | 'reminders'> = {
  habits: [habit],
  completions: [{ habitId: 'run', date: '2026-11-02', amount: null, done: null, skipped: false }],
  todos: [
    {
      id: 'call',
      title: 'Call',
      date: '2026-11-03',
      timeOfDay: 'anytime',
      done: false,
      doneAt: null,
      priority: false,
      position: 2,
      createdAt: '2026-11-03',
    },
  ],
  mood: [
    { date: '2026-11-02', mood: 4, motivation: 3, note: null, updatedAt: '2026-11-02T20:00:00Z' },
  ],
  reminders: [{ timeOfDay: 'morning', enabled: true, hour: 8, minute: 0 }],
};
const file = (over: object = {}) =>
  JSON.stringify({ ...buildBackup(tables, new Date('2026-11-03T10:00:00Z')), ...over });

describe('backup', () => {
  it('round-trips what was exported', () => {
    const result = parseBackup(file());

    expect(result).toEqual({ ok: true, backup: expect.objectContaining(tables) });
  });

  it('refuses text that is not a Hive backup', () => {
    for (const text of ['nope', '[]', '{"app":"other","version":1}', '']) {
      expect(parseBackup(text)).toEqual({ ok: false, reason: 'This file is not a Hive backup.' });
    }
  });

  it('refuses a backup from a newer version', () => {
    const result = parseBackup(file({ version: backupVersion + 1 }));

    expect(result.ok).toBe(false);
    expect(!result.ok && result.reason).toMatch(/newer version/);
  });

  it('refuses a damaged table: a missing one, a wrong type, an unknown part of the day', () => {
    const damaged = { ok: false, reason: 'This backup is damaged and was not imported.' };

    expect(parseBackup(file({ todos: undefined }))).toEqual(damaged);
    expect(parseBackup(file({ habits: [{ ...habit, position: '1' }] }))).toEqual(damaged);
    expect(parseBackup(file({ habits: [{ ...habit, timeOfDay: 'night' }] }))).toEqual(damaged);
  });

  it('refuses a completion of a habit that is not in the file', () => {
    const result = parseBackup(
      file({ completions: [{ habitId: 'ghost', date: '2026-11-02', amount: null }] }),
    );

    expect(result.ok).toBe(false);
  });
});

describe('backupFileName', () => {
  it('names the file after the day', () => {
    expect(backupFileName(new Date(2026, 10, 3))).toBe('hive-habits-2026-11-03.json');
  });
});

describe('backup, values out of range', () => {
  const damaged = { ok: false, reason: 'This backup is damaged and was not imported.' };
  const notBackup = { ok: false, reason: 'This file is not a Hive backup.' };

  it('refuses a version that is not a whole number from 1 up', () => {
    for (const version of [0, -1, 0.5, Number.NaN]) {
      expect(parseBackup(file({ version }))).toEqual(notBackup);
    }
  });

  it('refuses a reminder time or a mood score that cannot be', () => {
    const reminder = tables.reminders[0]!;
    const mood = tables.mood[0]!;
    for (const reminders of [
      [{ ...reminder, hour: 24 }],
      [{ ...reminder, hour: -1 }],
      [{ ...reminder, minute: 60 }],
      [{ ...reminder, minute: 1.5 }],
    ])
      expect(parseBackup(file({ reminders }))).toEqual(damaged);
    for (const row of [
      { ...mood, mood: 0 },
      { ...mood, mood: 6 },
      { ...mood, motivation: 0 },
    ])
      expect(parseBackup(file({ mood: [row] }))).toEqual(damaged);
  });

  it('refuses two rows with the same key, which would fail halfway through the import', () => {
    const todo = tables.todos[0]!;
    const completion = tables.completions[0]!;
    expect(parseBackup(file({ habits: [habit, habit] }))).toEqual(damaged);
    expect(parseBackup(file({ todos: [todo, { ...todo, title: 'Again' }] }))).toEqual(damaged);
    expect(parseBackup(file({ completions: [completion, { ...completion, amount: 2 }] }))).toEqual(
      damaged,
    );
    expect(parseBackup(file({ reminders: [tables.reminders[0], tables.reminders[0]] }))).toEqual(
      damaged,
    );
  });
});
