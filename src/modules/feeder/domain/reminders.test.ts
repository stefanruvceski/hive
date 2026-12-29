import type { Known } from './home-summary';
import { writePlan } from './meal-plan';
import type { Override } from './overrides';
import { emptyOn, planNotices } from './reminders';
import { defaultSettings, type Settings } from './settings';
import { meal } from './test-data';

const now = new Date('2026-12-28T12:00:00');
const plan = writePlan([meal('07:30', 1), meal('18:00', 2)]);
const off = writePlan([meal('07:30', 1, { enabled: 0 }), meal('18:00', 2, { enabled: 0 })]);
const known = (over: Partial<Known> = {}): Known => ({
  online: true,
  plan,
  readAt: now.toISOString(),
  signIn: false,
  ...over,
});
const skip: Override = {
  id: 'a',
  kind: 'skip',
  date: '2026-12-28',
  time: '18:00',
  original: meal('18:00', 2),
  temporary: null,
};
const notices = (
  settings: Partial<Settings> = {},
  over: Partial<Parameters<typeof planNotices>[0]> = {},
) =>
  planNotices({
    known: known(),
    settings: { ...defaultSettings, ...settings },
    overrides: [],
    byHand: 0,
    now,
    ...over,
  });

it('plans nothing when there is nothing to say', () => {
  expect(notices()).toEqual([]);
  expect(notices({ paused: { at: '', plan } }, { known: null })).toEqual([]);
});

it('says every morning that the feeder is paused, until a meal is on again', () => {
  const paused = { paused: { at: now.toISOString(), plan } };
  const planned = notices(paused, { known: known({ plan: off }) });
  expect(planned).toHaveLength(14);
  expect(planned[0]).toMatchObject({
    at: new Date('2026-12-29T09:00:00'),
    title: 'The feeder is paused',
    body: 'The cat gets no scheduled food. Open Hive to resume.',
  });
  expect(notices(paused)).toEqual([]);
});

it('asks to be opened once a one-day change is over, and again before it matters twice', () => {
  const planned = notices({}, { overrides: [skip] });
  expect(planned.map(({ at }) => at)).toEqual([
    new Date('2026-12-28T18:10:00'),
    new Date('2027-01-02T09:00:00'),
  ]);
  expect(planned[0]?.body).toContain('18:00');
});

it('asks once for all the one-day changes that are due at the same moment', () => {
  const afternoon: Override = {
    ...skip,
    id: 'b',
    time: '16:00',
    original: meal('16:00', 1),
  };
  const planned = notices({}, { overrides: [afternoon, skip] });
  expect(planned.map(({ at, title, body }) => [at, title, body])).toEqual([
    [
      new Date('2026-12-28T16:10:00'),
      'A one-day change is over',
      'Open Hive so the 16:00 meal goes back to normal.',
    ],
    [
      new Date('2026-12-28T18:10:00'),
      'A one-day change is over',
      'Open Hive so the 18:00 meal goes back to normal.',
    ],
    [
      new Date('2027-01-02T09:00:00'),
      'One-day changes are over',
      'Open Hive so the 16:00 and 18:00 meals go back to normal.',
    ],
  ]);
  expect(new Set(planned.map(({ id }) => id)).size).toBe(planned.length);
});

it('gives background checks three hours to put it back before it asks to be opened', () => {
  const planned = notices({ backgroundChecks: true }, { overrides: [skip] });
  expect(planned.map(({ at }) => at)).toEqual([
    new Date('2026-12-28T21:10:00'),
    new Date('2027-01-02T09:00:00'),
  ]);
});

it('reminds a day before the feeder is empty by the user’s own estimate', () => {
  const refill = { portions: 30, filledOn: '2026-12-25' };
  expect(emptyOn(refill, plan, 0)).toBe('2027-01-04');
  expect(emptyOn(refill, plan, 6)).toBe('2027-01-02');
  expect(emptyOn(refill, off, 0)).toBeNull();
  expect(emptyOn(refill, null, 0)).toBeNull();
  expect(notices({ refill })).toEqual([
    expect.objectContaining({
      at: new Date('2027-01-03T09:00:00'),
      body: expect.stringContaining('By your estimate'),
    }),
  ]);
  // Long over: no reminder about the past.
  expect(notices({ refill: { portions: 3, filledOn: '2026-12-01' } })).toEqual([]);
});
