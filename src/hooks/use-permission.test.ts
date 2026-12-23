import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { usePermission } from './use-permission';

it('is asked again when the app comes back from the phone’s settings', async () => {
  const listen = jest.spyOn(AppState, 'addEventListener');
  const has = jest.fn<Promise<boolean>, []>().mockResolvedValueOnce(false).mockResolvedValue(true);
  const { result } = await renderHook(() => usePermission(has));
  await waitFor(() => expect(result.current.allowed).toBe(false));
  await act(async () => {
    for (const [, listener] of listen.mock.calls) listener('active');
  });
  expect(result.current.allowed).toBe(true);
});

it('stays unknown when the phone doesn’t say', async () => {
  const { result } = await renderHook(() => usePermission(() => Promise.reject(new Error('no'))));
  expect(result.current.allowed).toBeNull();
});
