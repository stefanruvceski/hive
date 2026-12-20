import { renderHook } from '@testing-library/react-native';

import { useSubmitGuard } from './use-submit-guard';

describe('useSubmitGuard', () => {
  it('submits once until released', async () => {
    const { result } = await renderHook(() => useSubmitGuard());
    const submit = jest.fn<void, [() => void]>();

    result.current(submit);
    result.current(submit);
    expect(submit).toHaveBeenCalledTimes(1);

    submit.mock.calls[0]?.[0]();
    result.current(submit);
    expect(submit).toHaveBeenCalledTimes(2);
  });
});
