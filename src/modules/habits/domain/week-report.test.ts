import { habitsReport } from './week-report';

const habit = (id: string, more = {}) => ({ id, name: id, createdAt: '2026-12-14', ...more });
const done = (habitId: string, ...days: number[]) =>
  days.map((day) => ({ habitId, date: `2026-12-${day}` }));
const mood = (day: number, value: number) => ({
  date: `2026-12-${day}`,
  mood: value,
  motivation: 3,
  note: null,
  updatedAt: '',
});
const values = (report: ReturnType<typeof habitsReport>) =>
  Object.fromEntries(report.lines.map(({ id, value, before }) => [id, [value, before]]));

describe('habitsReport', () => {
  it('counts the week so far, and the week before', () => {
    const report = habitsReport(
      [habit('Read'), habit('Stretch')],
      [...done('Read', 14, 15, 21, 22, 23), ...done('Stretch', 21)],
      [mood(21, 4), mood(22, 5), mood(15, 2)],
      '2026-12-21',
      '2026-12-23',
    );
    expect(values(report)).toEqual({
      habits: ['4 of 6 (67 %)', '2 of 14 (14 %)'],
      full: ['1', undefined],
      weakest: ['Stretch', 'Stretch'],
      mood: ['4,5 of 5', '2 of 5'],
    });
  });

  it('asks nothing of a skipped day, a weekly habit or an archived one', () => {
    const report = habitsReport(
      [
        habit('Read'),
        habit('Swim', { scheduleType: 'weekly', scheduleTimes: 2 }),
        habit('Old', { archivedAt: '2026-12-22' }),
      ],
      [...done('Read', 21), { habitId: 'Read', date: '2026-12-22', skipped: true }],
      [],
      '2026-12-21',
      '2026-12-22',
    );
    expect(values(report)['habits']?.[0]).toBe('1 of 2 (50 %)');
  });

  it('has nothing to say without habits', () => {
    expect(habitsReport([], [], [], '2026-12-21', '2026-12-23').lines).toEqual([]);
  });

  it('gives each finished day its share, today left out', () => {
    const [shares] = habitsReport(
      [habit('Read')],
      done('Read', 21, 23),
      [],
      '2026-12-21',
      '2026-12-23',
    ).measures;
    expect(shares?.values.get('2026-12-21')).toBe(100);
    expect(shares?.values.get('2026-12-22')).toBe(0);
    expect(shares?.values.has('2026-12-23')).toBe(false);
    expect(shares?.values.has('2026-12-13')).toBe(false);
  });
});
