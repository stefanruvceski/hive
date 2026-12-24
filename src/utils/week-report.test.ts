import {
  addDays,
  type DayMeasure,
  type DaySplit,
  findPatterns,
  mondayOf,
  patternDays,
  weekMessage,
  withBefore,
} from './week-report';

const days = Array.from({ length: 28 }, (_, index) => addDays('2026-11-23', index));
const trained = new Set(days.filter((_, index) => index % 2 === 0));
const split: DaySplit = {
  id: 'workout',
  when: 'On days with a workout',
  days: trained,
  known: new Set(days),
};
const measure = (value: (day: string, index: number) => number): DayMeasure => ({
  id: 'habits',
  what: 'of habits done',
  format: (share) => `${Math.round(share)} %`,
  values: new Map(days.map((day, index) => [day, value(day, index)])),
});
const patterns = (of: DayMeasure, by = split) =>
  findPatterns([
    { app: 'health', report: { splits: [by], measures: [] } },
    { app: 'habits', report: { splits: [], measures: [of] } },
  ]);

describe('days', () => {
  it('finds the Monday, also across a year and the change of clocks', () => {
    expect(mondayOf('2026-12-27')).toBe('2026-12-21');
    expect(mondayOf('2026-12-21')).toBe('2026-12-21');
    expect(mondayOf('2027-01-01')).toBe('2026-12-28');
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
  });

  it('leaves out today and the days before the app was in use', () => {
    expect(patternDays('2026-12-23', '2026-12-20')).toEqual(['2026-12-20', '2026-12-21', '2026-12-22']); // prettier-ignore
    expect(patternDays('2026-12-23', '2020-01-01')).toHaveLength(56);
  });
});

describe('findPatterns', () => {
  it('says what goes together, with both numbers', () => {
    const found = patterns(measure((day, index) => (trained.has(day) ? 80 : 50) + (index % 3)));
    expect(found).toEqual([
      {
        id: 'workout-habits',
        text: 'On days with a workout: 81 % of habits done. Otherwise 51 %.',
      },
    ]);
  });

  it('keeps quiet about noise, small differences and too few days', () => {
    expect(patterns(measure((day, index) => (trained.has(day) ? 60 : 50) + ((index * 37) % 80)))).toEqual([]); // prettier-ignore
    expect(patterns(measure(() => 70))).toEqual([]);
    const few = { ...split, days: new Set(days.slice(0, 7)) };
    expect(
      patterns(
        measure((day) => (few.days.has(day) ? 90 : 10)),
        few,
      ),
    ).toEqual([]);
  });

  it('does not take a day it knows nothing about for a "no"', () => {
    const half = { ...split, known: trained };
    expect(
      patterns(
        measure((day) => (trained.has(day) ? 90 : 10)),
        half,
      ),
    ).toEqual([]);
  });

  it('compares one app with another, never with itself', () => {
    const report = { splits: [split], measures: [measure((day) => (trained.has(day) ? 90 : 10))] };
    expect(findPatterns([{ app: 'health', report }])).toEqual([]);
  });
});

describe('weekMessage', () => {
  const lines = withBefore(
    [{ id: 'done', label: 'Workouts', value: '3 of 4' }, { id: 'sauna', label: 'Sauna', value: '1' }], // prettier-ignore
    [{ id: 'done', label: 'Workouts', value: '2 of 4' }],
  );
  const message = (note: string) =>
    weekMessage({
      week: '21–27 Dec',
      open: true,
      parts: [{ title: 'Health', lines }],
      patterns: [{ id: 'a', text: 'A goes with B.' }],
      note,
    });

  it('holds the numbers, the week before, the patterns and the note', () => {
    const text = message(' Loše sam spavao ');
    expect(text).toContain('WEEK 21–27 Dec (not over yet)');
    expect(text).toContain('HEALTH\nWorkouts: 3 of 4 (week before: 2 of 4)\nSauna: 1');
    expect(text).toContain('- A goes with B.');
    expect(text).toMatch(/MY NOTE\nLoše sam spavao$/);
  });

  it('has no empty note', () => expect(message('  ')).not.toContain('MY NOTE'));
});
