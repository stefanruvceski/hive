import { QueryClient } from '@tanstack/react-query';

import { rollback } from './optimistic';

const key = ['thing'];
const writeKey = ['thing', 'write'];

function client(running: number) {
  // No garbage-collection timer, so nothing outlives the test.
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  jest.spyOn(queryClient, 'isMutating').mockReturnValue(running);
  queryClient.setQueryData(key, 'optimistic');
  return queryClient;
}

describe('rollback', () => {
  it('puts the snapshot back when the failing write is the only one', () => {
    const queryClient = client(1);
    rollback(queryClient, key, writeKey, 'before');
    expect(queryClient.getQueryData(key)).toBe('before');
    expect(queryClient.isMutating).toHaveBeenCalledWith({ mutationKey: writeKey });
  });

  it('keeps the cache when there was no snapshot, instead of wiping it', () => {
    const queryClient = client(1);
    rollback(queryClient, key, writeKey, undefined);
    expect(queryClient.getQueryData(key)).toBe('optimistic');
  });

  it('keeps a later write’s optimistic change while that write is still running', () => {
    const queryClient = client(2);
    rollback(queryClient, key, writeKey, 'before');
    expect(queryClient.getQueryData(key)).toBe('optimistic');
  });
});
