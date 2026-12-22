// Shared fixtures for Split's screen tests. Data hooks are mocked (09 §5); these are their values.
import type { Expense, Group, Payment, Person, SplitState } from '../data/queries';

export const person = (id: string, name: string, isMe = false): Person => ({
  id,
  name,
  isMe,
  createdAt: '2026-12-01T10:00:00.000Z',
});

export const group = (id: string, over: Partial<Group> = {}): Group => ({
  id,
  name: 'You & Ana',
  kind: 'couple',
  currency: 'RSD',
  simplify: true,
  defaultMethod: null,
  defaultValues: null,
  archivedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  members: ['me', 'ana'],
  ...over,
});

export const expense = (id: string, over: Partial<Expense> = {}): Expense => {
  const amount = over.amount ?? over.amountMinor ?? 100_000;
  return {
    id,
    groupId: 'g1',
    title: 'Dinner',
    amountMinor: amount,
    amount,
    currency: 'RSD',
    rate: 1,
    date: '2026-12-10',
    category: 'Food',
    method: 'equal',
    note: '',
    repeat: null,
    repeatOf: null,
    repeatThrough: null,
    createdAt: '2026-12-10T19:00:00.000Z',
    paidBy: { me: amount },
    values: {},
    items: [],
    ...over,
  };
};

export const payment = (id: string, over: Partial<Payment> = {}): Payment => ({
  id,
  groupId: 'g1',
  fromId: 'ana',
  toId: 'me',
  amountMinor: 10_000,
  date: '2026-12-12',
  note: '',
  createdAt: '2026-12-12T09:00:00.000Z',
  ...over,
});

export const me = person('me', 'You', true);
export const ana = person('ana', 'Ana');
export const bo = person('bo', 'Bo');

export const state = (over: Partial<SplitState> = {}): SplitState => ({
  me,
  people: [me, ana, bo],
  groups: [group('g1')],
  expenses: [],
  payments: [],
  ...over,
});

export const loaded = (data: unknown) =>
  ({ data, isError: false, error: null, refetch: jest.fn() }) as never;

export const pending = () =>
  ({ data: undefined, isError: false, error: null, refetch: jest.fn() }) as never;

export const failed = (refetch = jest.fn()) =>
  ({ data: undefined, isError: true, error: new Error('boom'), refetch }) as never;

export const mutation = (mutate = jest.fn()) => ({ mutate, isPending: false }) as never;

export const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
