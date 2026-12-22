import { File } from 'expo-file-system';

import { pickBackupText } from './backup-files';
import { BackupTooLargeError, maxBackupBytes } from '../domain/backup';

jest.mock('expo-file-system', () => ({ File: { pickFileAsync: jest.fn() }, Paths: {} }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));

const pick = (size: number) => {
  const text = jest.fn().mockResolvedValue('{}');
  jest
    .mocked(File.pickFileAsync)
    .mockResolvedValue({ canceled: false, result: { size, text } } as never);
  return text;
};

// D21: a video picked by mistake was read whole into memory.
it('refuses a huge file without reading it', async () => {
  const text = pick(maxBackupBytes + 1);
  await expect(pickBackupText()).rejects.toThrow(BackupTooLargeError);
  expect(text).not.toHaveBeenCalled();
});

it('reads a normal file, and nothing when the picker is cancelled', async () => {
  pick(100);
  await expect(pickBackupText()).resolves.toBe('{}');
  jest.mocked(File.pickFileAsync).mockResolvedValue({ canceled: true, result: null } as never);
  await expect(pickBackupText()).resolves.toBeNull();
});
