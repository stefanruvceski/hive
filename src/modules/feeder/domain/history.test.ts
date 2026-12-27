import { byHandSince, type Entry, feederWeek, wasReported } from './history';
import { meal } from './test-data';

const entry = (at: string, over: Partial<Entry> = {}): Entry => ({
  at: new Date(`2026-12-${at}:00`).toISOString(),
  kind: 'feed',
  result: 'sent',
  portions: 2,
  ...over,
});

it('counts what was given by hand, also what may have arrived', () => {
  const log = [
    entry('28T09:00'),
    entry('28T10:00', { result: 'unknown', portions: 1 }),
    entry('28T11:00', { result: 'failed' }),
    entry('28T12:00', { kind: 'report' }),
    entry('27T23:59'),
  ];
  expect(byHandSince(log, '2026-12-28')).toBe(3);
  expect(byHandSince(log, '2026-12-27')).toBe(5);
  expect(byHandSince(log, '2026-12-27', '2026-12-27')).toBe(2);
});

it('calls a meal reported only when Hive saw it at that time', () => {
  const dinner = meal('18:00', 2);
  const at = (time: string, portions = 2) => [entry(`28T${time}`, { kind: 'report', portions })];
  expect(wasReported(dinner, '2026-12-28', at('18:01'))).toBe(true);
  expect(wasReported(dinner, '2026-12-28', at('18:11'))).toBe(false);
  expect(wasReported(dinner, '2026-12-28', at('17:30'))).toBe(false);
  expect(wasReported(dinner, '2026-12-28', at('18:01', 1))).toBe(false);
  expect(wasReported(dinner, '2026-12-27', at('18:01'))).toBe(false);
  expect(wasReported(dinner, '2026-12-28', [entry('28T18:01')])).toBe(false);
});

it('tells the week by what Hive did, with the week before beside it', () => {
  const log = [
    entry('22T09:00'),
    entry('25T09:00', { portions: 1 }),
    entry('24T09:00', { kind: 'plan', portions: null, result: 'reported' }),
    entry('24T10:00', { kind: 'plan', portions: null, result: 'failed' }),
    entry('15T09:00', { portions: 5 }),
  ];
  expect(feederWeek(log, '2026-12-21')).toEqual({
    lines: [
      { id: 'feeder-by-hand', label: 'Portions by hand', value: '3', before: '5' },
      { id: 'feeder-changes', label: 'Schedule changes', value: '1' },
    ],
    splits: [],
    measures: [],
  });
  expect(feederWeek([], '2026-12-21').lines).toEqual([]);
});
