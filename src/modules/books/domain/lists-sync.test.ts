import type { Line, RemoteRow } from './boox';
import {
  countdownText,
  inBatches,
  isUnsent,
  lineKey,
  type LocalRow,
  mergeLists,
} from './lists-sync';

const line = (title: string, more: Partial<Line> = {}): Line => ({
  title,
  done: false,
  date: null,
  ...more,
});
const milk = line('Milk');
const ticked = line('Milk', { done: true });
const bread = line('Bread');

/** A row that says `now`, of which BOOX had `sent` at the last sync. */
const local = (id: string, now: Line, sent: Line | null, more: Partial<LocalRow> = {}) => ({
  id,
  serverId: sent && `s-${id}`,
  ...now,
  sent: sent && lineKey(sent),
  deleted: false,
  ...more,
});
const remote = (id: string, says: Line | null, customId: string | null = null): RemoteRow => ({
  serverId: `s-${id}`,
  customId,
  createdAt: null,
  line: says,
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
  ['new here', [local('a', milk, null)], [], { add: ['a'] }],
  ['new there', [], [remote('a', milk)], { take: [[null, 's-a']] }],
  ['the same on both', [local('a', milk, milk)], [remote('a', milk)], {}],
  ['changed here', [local('a', ticked, milk)], [remote('a', milk)], { change: [['a', 's-a']] }],
  ['changed there', [local('a', milk, milk)], [remote('a', bread)], { take: [['a', 's-a']] }],
  [
    'changed on both: the phone wins',
    [local('a', ticked, milk)],
    [remote('a', bread)],
    { change: [['a', 's-a']] },
  ],
  [
    'changed the same way on both',
    [local('a', ticked, milk)],
    [remote('a', ticked)],
    { take: [['a', 's-a']] },
  ],
  [
    'deleted here',
    [local('a', milk, milk, { deleted: true })],
    [remote('a', bread)],
    { remove: ['s-a'] },
  ],
  [
    'deleted here before BOOX had it',
    [local('a', milk, null, { deleted: true })],
    [],
    { forget: ['a'] },
  ],
  ['deleted there', [local('a', milk, milk)], [], { forget: ['a'] }],
  ['deleted there and changed here', [local('a', ticked, milk)], [], { add: ['a'] }],
  [
    'sent before, and the answer was lost',
    [local('a', ticked, null)],
    [remote('x', milk, 'a')],
    { change: [['a', 's-x']] },
  ],
  [
    'there in a way Hive can’t read: neither forgotten nor taken',
    [local('a', milk, milk)],
    [remote('a', null), remote('b', null)],
    {},
  ],
  [
    'known there under another id, from before the account was changed',
    [local('a', milk, null), local('b', milk, null)],
    [remote('x', milk), remote('y', line('Milk', { date: '2027-01-01' }))],
    {
      take: [
        ['a', 's-x'],
        [null, 's-y'],
      ],
      add: ['b'],
    },
  ],
])('%s', (_name, here, there, expected) => {
  expect(ids(mergeLists(here, there))).toEqual({ ...nothing, ...expected });
});

it('knows what BOOX still has to hear', () => {
  expect(isUnsent(local('a', milk, null))).toBe(true);
  expect(isUnsent(local('a', ticked, milk))).toBe(true);
  expect(isUnsent(local('a', milk, milk, { deleted: true }))).toBe(true);
  expect(isUnsent(local('a', milk, milk))).toBe(false);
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
