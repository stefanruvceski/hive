import { act, renderHook } from '@testing-library/react-native';
import * as Updates from 'expo-updates';
import { Alert, Linking, Platform } from 'react-native';

import { showSnackbar } from '@/components/ui/snackbar';
import { publicJson } from '@/lib/api';

import { useUpdateCheck } from './use-update-check';

const mockUpdates = {
  isEnabled: true,
  channel: 'preview',
  runtimeVersion: 'a'.repeat(40),
  createdAt: new Date('2026-12-27T17:20:00Z'),
};
jest.mock('expo-updates', () => ({
  __esModule: true,
  get channel() {
    return mockUpdates.channel;
  },
  get runtimeVersion() {
    return mockUpdates.runtimeVersion;
  },
  get createdAt() {
    return mockUpdates.createdAt;
  },
  isEnabled: true,
  checkForUpdateAsync: jest.fn(async () => ({ isAvailable: false })),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
}));
jest.mock('@/lib/api', () => ({ publicJson: jest.fn() }));
jest.mock('@/components/ui/snackbar', () => ({ showSnackbar: jest.fn() }));
jest.mock('@/lib/error-log', () => ({ logAppError: jest.fn() }));

const tag = `preview-${'b'.repeat(40)}`;
const apk = `https://github.com/stefanruvceski/hive/releases/download/${tag}/hive-preview.apk`;
const newer = [
  {
    tag_name: tag,
    published_at: '2026-12-28T10:00:00Z',
    assets: [{ browser_download_url: apk }],
  },
];

async function check() {
  const { result } = await renderHook(() => useUpdateCheck());
  await act(async () => result.current.check());
  expect(result.current.checking).toBe(false);
}

let alert: jest.SpyInstance;
let open: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockUpdates.channel = 'preview';
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.mocked(publicJson).mockResolvedValue(newer);
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});
afterEach(() => jest.restoreAllMocks());

const upToDate = { message: 'Hive is up to date.' };

it('offers a new app version, and downloads it only when told to', async () => {
  await check();
  expect(alert).toHaveBeenCalledWith(
    'A new app version is ready',
    expect.stringContaining('Make a backup first'),
    expect.anything(),
  );
  expect(showSnackbar).not.toHaveBeenCalled();
  expect(open).not.toHaveBeenCalled();
  alert.mock.lastCall?.[2]
    ?.find((button: { text: string }) => button.text === 'Download')
    ?.onPress?.();
  expect(open).toHaveBeenCalledWith(apk);
});

it('says that Hive is up to date when there is no new app version either', async () => {
  jest.mocked(publicJson).mockResolvedValue([]);
  await check();
  expect(showSnackbar).toHaveBeenCalledWith(upToDate);
  expect(alert).not.toHaveBeenCalled();
});

it('does not say that Hive is up to date when it could not find out', async () => {
  jest.mocked(publicJson).mockRejectedValue(new Error('offline'));
  await check();
  expect(showSnackbar).toHaveBeenCalledTimes(1);
  expect(showSnackbar).toHaveBeenCalledWith({
    message: "No update for this version. Couldn't check for a new app version.",
    tone: 'error',
  });
});

it('takes an update first: it needs no installing', async () => {
  jest.mocked(Updates.checkForUpdateAsync).mockResolvedValueOnce({ isAvailable: true } as never);
  jest.mocked(Updates.fetchUpdateAsync).mockResolvedValueOnce({ isNew: true } as never);
  await check();
  expect(alert).toHaveBeenCalledWith('An update is ready', expect.anything(), expect.anything());
  expect(publicJson).not.toHaveBeenCalled();
});

it.each([
  ['the store’s app', 'production', 'android' as const],
  ['iOS', 'preview', 'ios' as const],
])('asks GitHub nothing on %s', async (_name, channel, os) => {
  mockUpdates.channel = channel;
  jest.replaceProperty(Platform, 'OS', os);
  await check();
  expect(publicJson).not.toHaveBeenCalled();
  expect(showSnackbar).toHaveBeenCalledWith(upToDate);
});
