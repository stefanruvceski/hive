import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';

import { forgetSecrets, readSecret, secretNames, writeSecret } from './secrets';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

beforeEach(() => jest.clearAllMocks());

it('keeps a trimmed key, and forgets it when it is empty', async () => {
  await writeSecret('health.coach', ' sk ');
  expect(setItemAsync).toHaveBeenCalledWith('health.coach', 'sk');
  await writeSecret('health.coach', '  ');
  await writeSecret('health.coach', null);
  expect(deleteItemAsync).toHaveBeenCalledTimes(2);
  jest.mocked(getItemAsync).mockResolvedValueOnce('sk');
  expect(await readSecret('health.coach')).toBe('sk');
  expect(await readSecret('health.coach')).toBeNull();
});

it('forgets every one of them with "delete everything"', async () => {
  await forgetSecrets();
  expect(jest.mocked(deleteItemAsync).mock.calls.map(([name]) => name)).toEqual([...secretNames]);
});
