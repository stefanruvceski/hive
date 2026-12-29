// Shared by the screen tests: what the mocked data hooks return.
import type { UseMutationResult } from '@tanstack/react-query';

import type { ListedPrint, Printer } from '../data/queries';

export const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

export const printer: Printer = {
  id: 'p1',
  uuid: null,
  name: 'Kitchen SELPHY',
  host: '192.168.1.20',
  port: 631,
  createdAt: '2026-12-01T10:00:00.000Z',
  lastUsedAt: null,
};

export const job = (over: Partial<ListedPrint> = {}): ListedPrint => ({
  id: 'j1',
  printerId: 'p1',
  printerJobId: 4,
  paper: 'postcard',
  copies: 2,
  photos: 1,
  finish: 'borderless',
  status: 'completed',
  problem: null,
  doubt: null,
  createdAt: '2026-12-27T13:34:00.000Z',
  finishedAt: '2026-12-27T13:35:00.000Z',
  settledAt: null,
  hiveSaid: null,
  sideways: false,
  archivedAt: null,
  picture: null,
  ...over,
});

/** A query that has its data. */
export const loaded = <T>(data: T) =>
  ({ data, isError: false, isFetching: false, refetch: jest.fn() }) as never;

export const mutation = <TResult, TInput>(mutate = jest.fn()) =>
  ({ mutate, isPending: false }) as unknown as UseMutationResult<TResult, Error, TInput, unknown>;
