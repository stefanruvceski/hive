import { act, renderHook } from '@testing-library/react-native';

import { setAppNumberFormat } from '@/utils/number-format';

import { useNumberFormat } from './use-number-format';

describe('useNumberFormat', () => {
  afterEach(() => setAppNumberFormat('sr'));

  it('follows the format chosen in Settings', async () => {
    const { result } = await renderHook(() => useNumberFormat());
    expect(result.current).toBe('sr');
    await act(() => setAppNumberFormat('en'));
    expect(result.current).toBe('en');
  });
});
