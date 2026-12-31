// Shared by the screen tests: what the mocked data hooks return.
import type { UseMutationResult } from '@tanstack/react-query';

import type { BookItem } from '../data/shelf-queries';

export const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

export const item = (over: Partial<BookItem> = {}): BookItem => ({
  id: 'b1',
  kind: 'book',
  title: 'Seobe',
  author: 'Miloš Crnjanski',
  format: 'epub',
  file: 'b1.epub',
  cover: 'b1.cover.jpg',
  size: 1_200_000,
  state: 'to-read',
  finishedAt: null,
  addedAt: '2026-12-30T10:00:00.000Z',
  hasFile: true,
  coverUri: 'file:///kept/books/b1.cover.jpg',
  ...over,
});

/** A query that has its data. */
export const loaded = <T>(data: T, over: object = {}) =>
  ({ data, isError: false, isFetching: false, refetch: jest.fn(), ...over }) as never;

export const failed = (error: Error = new Error('SELECT failed')) =>
  ({ data: undefined, isError: true, error, isFetching: false, refetch: jest.fn() }) as never;

/** Pages of a list, all of them there. */
export const pages = (...items: object[]) =>
  loaded(
    { pages: items, pageParams: [] },
    {
      hasNextPage: false,
      isFetchingNextPage: false,
      isFetchNextPageError: false,
      fetchNextPage: jest.fn(),
    },
  );

export const mutation = <TResult, TInput>(mutate = jest.fn(), over: object = {}) =>
  ({
    mutate,
    isPending: false,
    isSuccess: false,
    error: null,
    ...over,
  }) as unknown as UseMutationResult<
    TResult,
    Error,
    TInput,
    // A mock has no context.
    never
  >;

/** Calls back the way the real hook does. */
export const succeeds = (result?: unknown) =>
  jest.fn(
    (_input: unknown, options?: { onSuccess?: (r: unknown) => void; onSettled?: () => void }) => {
      options?.onSuccess?.(result);
      options?.onSettled?.();
    },
  );
export const fails = (error: Error) =>
  jest.fn((_input: unknown, options?: { onError?: (e: Error) => void; onSettled?: () => void }) => {
    options?.onError?.(error);
    options?.onSettled?.();
  });
