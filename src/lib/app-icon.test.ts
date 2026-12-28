import { requireOptionalNativeModule } from 'expo';

import { canChangeAppIcon, setAppIcon } from './app-icon';

jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn() }));
const mockedModule = jest.mocked(requireOptionalNativeModule);

it('does nothing on a phone without the native part (iOS)', async () => {
  mockedModule.mockReturnValue(null);

  expect(canChangeAppIcon()).toBe(false);
  await expect(setAppIcon('beehive')).resolves.toBeUndefined();
});

it('asks the phone for the icon, and does not hide that it failed', async () => {
  const setWhenLeft = jest
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('no'));
  mockedModule.mockReturnValue({ setWhenLeft });

  expect(canChangeAppIcon()).toBe(true);
  await expect(setAppIcon('beehive')).resolves.toBeUndefined();
  expect(setWhenLeft).toHaveBeenCalledWith('beehive');
  await expect(setAppIcon('letter')).rejects.toThrow('no');
});
