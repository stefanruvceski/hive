import type { RemoteRow } from './boox';
import { countdownText, inBatches, type LocalRow, mergeLists } from './lists-sync';

const early = '2026-12-01T10:00:00.000Z';
const late = '2026-12-02T10:00:00.000Z';

const local = (id: string, more: Partial<LocalRow> = {}): LocalRow => ({
  id,
  serverId: `s-${id}`,
  updatedAt: early,
  syncedAt: early,
  deleted: false,
  ...more,
});
const remote = (id: string, more: Partial<RemoteRow> = {}): RemoteRow => ({
  serverId: `s-${id}`,
  customId: null,
  title: id,
  done: false,
  date: null,
  createdAt: early,
  updatedAt: early,
  ...more,
});

const ids = (merge: ReturnType<typeof mergeLists<LocalRow>>) => ({
  take: merge.take.map(({ id, remote: { serverId } }) => [id, serverId]),
  forget: merge.forget,
  remove: merge.remove.map(({ serverId }) => serverId),
  add: merge.add.map(({ id }) => id),
  change: merge.change.map(({ id, serverId }) => [id, serverId]),
});
const nothing = { take: [], forget: [], remove: [], add: [], change: [] };

it.each<[string, LocalRow[], RemoteRow[], Partial<ReturnType<typeof ids>>]>([
  ['new here', [local('a', { serverId: null, syncedAt: null })], [], { add: ['a'] }],
  ['new there', [], [remote('a')], { take: [[null, 's-a']] }],
  ['the same on both', [local('a')], [remote('a')], { take: [['a', 's-a']] }],
  ['changed here', [local('a', { updatedAt: late })], [remote('a')], { change: [['a', 's-a']] }],
  ['changed there', [local('a')], [remote('a', { updatedAt: late })], { take: [['a', 's-a']] }],
  [
    'changed on both, there last',
    [local('a', { updatedAt: early, syncedAt: null })],
    [remote('a', { updatedAt: late })],
    { take: [['a', 's-a']] },
  ],
  [
    'changed on both, here last',
    [local('a', { updatedAt: late, syncedAt: null })],
    [remote('a')],
    { change: [['a', 's-a']] },
  ],
  [
    'deleted here',
    [local('a', { deleted: true })],
    [remote('a', { updatedAt: late })],
    { remove: ['s-a'] },
  ],
  [
    'deleted here before BOOX had it',
    [local('a', { serverId: null, deleted: true })],
    [],
    { forget: ['a'] },
  ],
  ['deleted there', [local('a', { updatedAt: late })], [], { forget: ['a'] }],
  [
    'sent before, and the answer was lost',
    [local('a', { serverId: null, syncedAt: null })],
    [remote('x', { customId: 'a' })],
    { change: [['a', 's-x']] },
  ],
])('%s', (_name, here, there, expected) => {
  expect(ids(mergeLists(here, there))).toEqual({ ...nothing, ...expected });
});

it('sends at most a hundred at a time', () => {
  expect(inBatches(new Array(201).fill(0)).map((batch) => batch.length)).toEqual([100, 100, 1]);
  expect(inBatches([])).toEqual([]);
});

it.each([
  ['2027-01-01', 'Tomorrow'],
  ['2026-12-31', 'Today'],
  ['2026-12-30', 'Yesterday'],
  ['2027-03-31', 'In 90 days'],
  ['2026-10-01', '91 days ago'],
])('%s is %s', (date, text) => {
  expect(countdownText(date, '2026-12-31')).toBe(text);
});
