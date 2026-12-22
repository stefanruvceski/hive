import { act, renderHook } from '@testing-library/react-native';
import * as Updates from 'expo-updates';
import { Alert } from 'react-native';

import { showSnackbar } from '@/components/ui/snackbar';

import { useUpdateCheck } from './use-update-check';

jest.mock('expo-updates', () => ({
  isEnabled: true,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/components/ui/snackbar', () => ({ showSnackbar: jest.fn() }));
jest.mock('@/lib/error-log', () => ({ logAppError: jest.fn() }));

const found = (isAvailable: boolean) =>
  jest
    .mocked(Updates.checkForUpdateAsync)
    .mockResolvedValue({ isAvailable, isRollBackToEmbedded: false } as never);

async function check() {
  const { result } = await renderHook(() => useUpdateCheck());
  await act(async () => result.current.check());
  expect(result.current.checking).toBe(false);
}

beforeEach(() => jest.clearAllMocks());

describe('useUpdateCheck', () => {
  it('says so when Hive is up to date', async () => {
    found(false);
    await check();
    expect(showSnackbar).toHaveBeenCalledWith({ message: 'Hive is up to date.' });
    expect(Updates.fetchUpdateAsync).not.toHaveBeenCalled();
  });

  it('downloads an update and restarts only when told to', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    found(true);
    jest
      .mocked(Updates.fetchUpdateAsync)
      .mockResolvedValue({ isNew: true, isRollBackToEmbedded: false } as never);
    await check();

    expect(Updates.reloadAsync).not.toHaveBeenCalled();
    alert.mock.lastCall?.[2]?.find((button) => button.text === 'Restart Now')?.onPress?.();
    expect(Updates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  it('survives being offline', async () => {
    jest.mocked(Updates.checkForUpdateAsync).mockRejectedValue(new Error('offline'));
    await check();
    expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ tone: 'error' }));
  });
});
