import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import { useConnectBoox } from './account-queries';
import {
  useCountdowns,
  useDeleteFromList,
  useRestoreToList,
  useSaveCountdown,
  useSaveTodo,
  useSyncList,
  useTickTodo,
  useTodos,
  useUnsent,
} from './list-queries';
import { booksPrefs, booksTodos } from './schema';
import { boox } from './testing/fake-boox';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api'),
  remote: jest.requireActual('./testing/fake-boox').answerAsBoox,
}));
const mockSecrets = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (name: string) => mockSecrets.get(name) ?? null,
  setItemAsync: async (name: string, value: string) => void mockSecrets.set(name, value),
  deleteItemAsync: async (name: string) => void mockSecrets.delete(name),
}));

beforeEach(async () => {
  boox.reset();
  boox.now = '2026-12-31T12:00:00.000Z';
  mockSecrets.clear();
  await openTestDatabase();
});

const connect = () => runMutation(useConnectBoox, { email: 'me@example.com', code: '123456' });
const syncTodos = () => runMutation(() => useSyncList('todos'), undefined);
const todos = async () => (await readQuery(useTodos)).map(({ title, done }) => [title, done]);
const idOf = async (title: string) =>
  (await readQuery(useTodos)).find((todo) => todo.title === title)?.id ?? '';
const unsent = () => readQuery(() => useUnsent('todos'));

it('works without an account, and sends everything once there is one', async () => {
  await runMutation(useSaveTodo, { id: null, title: ' Milk ' });
  await runMutation(useSaveTodo, { id: null, title: 'Bread' });
  await runMutation(useTickTodo, { id: await idOf('Milk'), done: true });
  await expect(syncTodos()).rejects.toMatchObject({ problem: 'sign-in' });
  expect(await todos()).toEqual([
    ['Bread', false],
    ['Milk', true],
  ]);

  await connect();
  await syncTodos();
  expect(boox.todos.map(({ content, finished }) => [content, finished])).toEqual([
    ['Milk', true],
    ['Bread', false],
  ]);
  expect(await unsent()).toBe(false);
  // Nothing changed: the second time only asks.
  boox.asked = [];
  await syncTodos();
  expect(boox.asked).toEqual(['GET /api/v2/nano/todo']);
});

it('takes what was entered elsewhere, and sends changes and deletions', async () => {
  boox.todos = [
    { _id: 'a', content: 'From BOOX', finished: false, updatedAt: boox.now, createdAt: boox.now },
    { _id: 'b', content: 'To delete', finished: false, updatedAt: boox.now, createdAt: boox.now },
  ];
  await connect();
  await syncTodos();
  expect((await todos()).map(([title]) => title).sort()).toEqual(['From BOOX', 'To delete']);

  await runMutation(useSaveTodo, { id: await idOf('From BOOX'), title: 'Changed here' });
  await runMutation(() => useDeleteFromList('todos'), await idOf('To delete'));
  expect(await todos()).toEqual([['Changed here', false]]);
  expect(await unsent()).toBe(true);
  await syncTodos();
  expect(boox.todos.map(({ _id, content }) => [_id, content])).toEqual([['a', 'Changed here']]);
  expect(getDb().select().from(booksTodos).all()).toHaveLength(1);

  boox.todos = [];
  await syncTodos();
  expect(await todos()).toEqual([]);
});

it('does not add a to-do twice when the answer was lost', async () => {
  await connect();
  await runMutation(useSaveTodo, { id: null, title: 'Once' });
  boox.loseNext = true;
  await expect(syncTodos()).rejects.toMatchObject({ problem: 'offline' });
  expect(await unsent()).toBe(true);

  await syncTodos();
  expect(boox.todos.map(({ content }) => content)).toEqual(['Once']);
  expect(await todos()).toEqual([['Once', false]]);
  expect(await unsent()).toBe(false);
});

describe('Undo of a deletion', () => {
  const remove = async (title: string) => {
    const row = await runMutation(() => useDeleteFromList('todos'), await idOf(title));
    if (!row) throw new Error('nothing deleted');
    return row;
  };
  const undo = (row: Awaited<ReturnType<typeof remove>>) =>
    runMutation(() => useRestoreToList('todos'), row);

  beforeEach(async () => {
    await connect();
    await runMutation(useSaveTodo, { id: null, title: 'Keep' });
    await syncTodos();
  });
  const everywhere = async () => {
    await syncTodos();
    const there = boox.todos.map(({ content }) => content);
    return { here: await todos(), there, unsent: await unsent() };
  };
  const kept = { here: [['Keep', false]], there: ['Keep'], unsent: false };

  it('works before BOOX has heard of it', async () => {
    await undo(await remove('Keep'));
    expect(await everywhere()).toEqual(kept);
  });

  it('works after BOOX has deleted it too', async () => {
    const row = await remove('Keep');
    await syncTodos();
    expect(boox.todos).toEqual([]);
    await undo(row);
    expect(await everywhere()).toEqual(kept);
  });

  it('works while BOOX is deleting it', async () => {
    await remove('Keep');
    boox.meanwhile = () => getDb().update(booksTodos).set({ deleted: false }).run();
    await syncTodos();
    expect(await everywhere()).toEqual(kept);
  });
});

it('keeps a tick made while the list was on its way', async () => {
  await connect();
  await runMutation(useSaveTodo, { id: null, title: 'Milk' });
  // BOOX's clock is ahead of the phone's: its copy looks newer than the tick.
  boox.now = '2099-01-01T00:00:00.000Z';
  boox.meanwhile = () => getDb().update(booksTodos).set({ done: true }).run();
  await syncTodos();
  expect(await unsent()).toBe(true);
  await syncTodos();
  expect(await todos()).toEqual([['Milk', true]]);
  expect(boox.todos).toMatchObject([{ content: 'Milk', finished: true }]);
});

it('does not lose a list whose rows BOOX writes in another way', async () => {
  await connect();
  await runMutation(useSaveTodo, { id: null, title: 'Milk' });
  await syncTodos();
  boox.todos = boox.todos.map(({ _id }) => ({ _id, text: 'Milk', updatedAt: 'yesterday' }));
  await syncTodos();
  expect(await todos()).toEqual([['Milk', false]]);
});

it('keeps the list when another account is connected', async () => {
  await connect();
  await runMutation(useSaveTodo, { id: null, title: 'Mine' });
  await syncTodos();
  boox.reset();
  boox.uid = 'someone-else';

  await connect();
  await syncTodos();
  expect(await todos()).toEqual([['Mine', false]]);
  expect(boox.todos.map(({ content }) => content)).toEqual(['Mine']);
});

it('keeps a restored list that is from another account', async () => {
  await connect();
  await runMutation(useSaveTodo, { id: null, title: 'Mine' });
  await syncTodos();
  // The backup was made with another account; the one in the Keystore stays.
  getDb().update(booksPrefs).set({ account: 'someone-else' }).run();
  getDb().update(booksTodos).set({ serverId: 'their-id' }).run();
  await syncTodos();
  expect(await todos()).toEqual([['Mine', false]]);
  expect(boox.todos).toHaveLength(1);
});

it('does not double a list when an account comes back', async () => {
  boox.todos = [{ _id: 'a', content: 'From BOOX', finished: false, createdAt: boox.now }];
  await connect();
  await syncTodos();
  const first = boox.todos;
  boox.reset();
  boox.uid = 'someone-else';
  await connect();
  await syncTodos();
  boox.reset();
  boox.todos = first;
  await connect();
  await syncTodos();
  expect(await todos()).toEqual([['From BOOX', false]]);
  expect(boox.todos).toHaveLength(1);
});

it('keeps countdowns with their day', async () => {
  boox.countdowns = [
    { _id: 'c', title: 'Sea', date: '2027-06-30T22:00:00.000Z', updatedAt: boox.now },
  ];
  await connect();
  await runMutation(useSaveCountdown, { id: null, title: 'Exam', date: '2027-01-20' });
  await runMutation(() => useSyncList('countdowns'), undefined);
  expect(await readQuery(useCountdowns)).toMatchObject([
    { title: 'Exam', date: '2027-01-20' },
    { title: 'Sea', date: '2027-07-01' },
  ]);
  expect(boox.countdowns[1]).toMatchObject({ title: 'Exam', date: '2027-01-20' });
});

it.each([
  ['  ', 'needs a text'],
  ['x'.repeat(41), 'too long'],
])('refuses %p', async (title, reason) => {
  await expect(runMutation(useSaveTodo, { id: null, title })).rejects.toThrow(reason);
});

it('refuses a countdown without a real day', async () => {
  const input = { id: null, title: 'x', date: '2027-02-30' };
  await expect(runMutation(useSaveCountdown, input)).rejects.toThrow('date');
});
