import { act, render } from '@testing-library/react-native';

import { showSnackbar } from '@/components/ui/snackbar';
import { useAppSettings } from '@/hooks/use-app-settings';
import { setAppIcon } from '@/lib/app-icon';
import { logAppError } from '@/lib/error-log';
import type { LogoId } from '@/utils/logos';

import { AppIconSync } from './app-icon-sync';

jest.mock('@/hooks/use-app-settings');
jest.mock('@/lib/app-icon', () => ({ setAppIcon: jest.fn() }));
jest.mock('@/lib/error-log', () => ({ logAppError: jest.fn() }));
jest.mock('@/components/ui/snackbar', () => ({ showSnackbar: jest.fn() }));

const stored = (logo: LogoId | null) =>
  jest.mocked(useAppSettings).mockReturnValue({ data: logo ? { logo } : undefined } as never);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(setAppIcon).mockResolvedValue(undefined);
});

it('gives the phone the stored logo at the start, and again when another is chosen', async () => {
  stored(null);
  const { rerender } = await render(<AppIconSync />);
  expect(setAppIcon).not.toHaveBeenCalled();

  stored('comb');
  await rerender(<AppIconSync />);
  stored('letter');
  await rerender(<AppIconSync />);
  await rerender(<AppIconSync />);
  expect(jest.mocked(setAppIcon).mock.calls).toEqual([['comb'], ['letter']]);
});

it('says that the icon did not change only to someone who has just chosen it', async () => {
  jest.mocked(setAppIcon).mockRejectedValue(new Error('no'));
  stored('comb');
  const { rerender } = await render(<AppIconSync />);
  await act(async () => undefined);
  expect(logAppError).toHaveBeenCalledTimes(1);
  expect(showSnackbar).not.toHaveBeenCalled();

  stored('beehive');
  await rerender(<AppIconSync />);
  await act(async () => undefined);
  expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ tone: 'error' }));
});
