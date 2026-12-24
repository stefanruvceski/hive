import { session, testData, wellness } from './test-data';
import { healthReport } from './week-report';

const MONDAY = '2026-12-14';
const TODAY = '2026-12-23';
const hours = (count: number) => count * 3600;

describe('healthReport', () => {
  it('counts the workouts, sauna, sleep and weight of a week beside the week before', () => {
    const { lines } = healthReport(
      testData({
        startedOn: '2026-12-01',
        sessions: [session('2026-12-15', [], { saunaMinutes: 15 })],
        wellness: [
          wellness('2026-12-14', { sleepSeconds: hours(7) }),
          wellness('2026-12-15', { sleepSeconds: hours(8) }),
          wellness('2026-12-08', { sleepSeconds: hours(6) }),
        ],
        weights: [{ date: '2026-12-16', kg: 82.4, source: 'manual' }],
      }),
      MONDAY,
      TODAY,
    );
    const values = new Map(lines.map((line) => [line.id, line]));
    expect(values.get('workouts')).toMatchObject({ value: '1 of 6', before: '0 of 6' });
    expect(values.get('sauna')).toMatchObject({ value: '1×' });
    expect(values.get('sleep')).toMatchObject({ value: '7h 30m', before: '6h 0m' });
    expect(values.get('weight')).toMatchObject({ value: '82,4 kg' });
  });

  it('says nothing about a week before Health was in use', () => {
    for (const monday of [MONDAY, '2026-12-21']) {
      expect(healthReport(testData({ startedOn: null }), monday, TODAY).lines).toEqual([]);
    }
  });

  it('sorts days by workout and short night, and leaves nights nobody measured out', () => {
    const { splits, measures } = healthReport(
      testData({
        startedOn: '2026-12-14',
        sessions: [session('2026-12-15', [])],
        wellness: [
          wellness('2026-12-15', { sleepSeconds: hours(5) }),
          wellness('2026-12-16', { sleepSeconds: hours(8) }),
        ],
      }),
      MONDAY,
      TODAY,
    );
    const split = (id: string) => splits.find((entry) => entry.id === id)!;
    expect([...split('workout').days]).toEqual(['2026-12-15']);
    expect(split('workout').known.size).toBe(9);
    expect([...split('short-night').days]).toEqual(['2026-12-15']);
    expect(split('short-night').known.size).toBe(2);
    expect([...measures[0]!.values.keys()]).toEqual(['2026-12-15', '2026-12-16']);
  });
});
