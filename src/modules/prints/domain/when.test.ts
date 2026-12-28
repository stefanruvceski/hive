import { localStamp, tookText } from './when';

it('says when in the time of the phone, not in UTC', () => {
  // Jest runs in Belgrade: an hour ahead in winter, already the next day.
  expect(localStamp('2026-12-27T23:30:00.000Z')).toBe('2026-12-28T00:30');
  expect(localStamp(Date.parse('2026-07-01T10:05:00.000Z'))).toBe('2026-07-01T12:05');
  expect(localStamp('some day')).toBe('some day');
});

it.each([
  ['a print', { finishedAt: '2026-12-27T13:35:20.000Z' }, '1 min'],
  ['a quick answer', { finishedAt: '2026-12-27T13:34:05.000Z' }, '1 min'],
  ['many copies', { copies: 18, finishedAt: '2026-12-27T13:54:00.000Z' }, '20 min'],
  ['Hive opened again much later', { finishedAt: '2026-12-27T19:00:00.000Z' }, null],
  ['the clock set back', { finishedAt: '2026-12-27T13:00:00.000Z' }, null],
  ['one still going', { status: 'printing' as const, finishedAt: null }, null],
  ['a failed one', { status: 'failed' as const, finishedAt: '2026-12-27T13:35:00.000Z' }, null],
])('says how long it took: %s', (_, over, expected) => {
  const job = { status: 'completed' as const, copies: 1, createdAt: '2026-12-27T13:34:00.000Z' };
  expect(tookText({ ...job, ...over })).toBe(expected);
});
