// Jest only, never bundled: runs a data hook against the in-memory database (./index.ts).
import { QueryClient, QueryClientProvider, type UseMutationResult } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

function client() {
  // Nothing is collected or retried: no timers outlive the test, and errors surface at once.
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
}

function wrapperFor(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

/** Calls a mutation hook once with `input` and resolves with its result (or rejects with its error). */
export async function runMutation<TInput, TResult>(
  useHook: () => UseMutationResult<TResult, Error, TInput, unknown>,
  input: TInput,
): Promise<TResult> {
  const { result } = await renderHook(useHook, { wrapper: wrapperFor(client()) });
  let output: TResult | undefined;
  await act(async () => {
    output = await result.current.mutateAsync(input);
  });
  return output as TResult;
}

/** Reads a query hook once it has data. */
export async function readQuery<T>(useHook: () => { data: T | undefined; isSuccess: boolean }) {
  const { result } = await renderHook(useHook, { wrapper: wrapperFor(client()) });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  return result.current.data as T;
}
