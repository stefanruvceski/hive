import { backupReminder } from './backup-reminder';

const now = new Date('2026-12-22T10:00:00.000Z');
const used = (...dates: string[]) => dates.map((date) => ({ moduleId: 'money', date, opens: 1 }));

describe('backupReminder', () => {
  it.each([
    ['a recent backup', '2026-12-10T10:00:00.000Z', used('2026-11-25'), null],
    ['an old backup', '2026-11-01T10:00:00.000Z', used(), 'Your last backup is over 30 days old'],
    ['no backup after a week of use', null, used('2026-12-15'), 'You have no backup yet'],
    ['no backup in the first days', null, used('2026-12-20', '2026-12-22'), null],
    ['no backup and nothing opened', null, used(), null],
  ])('%s', (_name, lastBackup, usage, expected) => {
    expect(backupReminder(lastBackup, usage, '2026-12-22', now)).toBe(expected);
  });
});
