import {
  canOpenFolder,
  MAX_BACKUP_BYTES,
  readLatestFromFolder,
  writeBackupToFolder,
} from './backup-files';

// A folder in memory: expo-file-system has no Jest implementation.
const mockFiles = new Map<string, string>();
const mockFail = { write: false, cut: false, list: false };
/** Reported sizes that differ from the stored text (a huge file without storing it). */
const mockSizes = new Map<string, number>();

jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => {
  class File {
    constructor(public name: string) {}
    get size() {
      return mockSizes.get(this.name) ?? (mockFiles.get(this.name) ?? '').length;
    }
    async text() {
      return mockFiles.get(this.name) ?? '';
    }
    async write(text: string) {
      if (mockFail.write) throw new Error('disk full');
      mockFiles.set(this.name, mockFail.cut ? text.slice(0, 1) : text);
    }
    delete() {
      mockFiles.delete(this.name);
    }
    // As on Android, where the chosen folder is a content:// one.
    rename() {
      throw new Error('This method cannot be used with content URIs');
    }
  }
  class Directory {
    list() {
      if (mockFail.list) throw new Error('no access');
      return [...mockFiles.keys()].map((name) => new File(name));
    }
    createFile(name: string) {
      mockFiles.set(name, '');
      return new File(name);
    }
  }
  return { File, Directory, Paths: {} };
});

const now = new Date(2026, 11, 20, 9);
/** Made earlier that day, by a version without the time in the name. */
const name = 'hive-backup-2026-12-20.json';
const written = 'hive-backup-2026-12-20-090000.json';

beforeEach(() => {
  mockFiles.clear();
  mockSizes.clear();
  Object.assign(mockFail, { write: false, cut: false, list: false });
});

describe('writeBackupToFolder', () => {
  it('replaces the backup of the same day', async () => {
    mockFiles.set(name, 'old');
    await writeBackupToFolder('folder', 'new', now);
    expect(Object.fromEntries(mockFiles)).toEqual({ [written]: 'new' });
  });

  it('keeps the backups of other days and files that are not ours', async () => {
    mockFiles.set('hive-backup-2026-12-19-200000.json', 'yesterday');
    mockFiles.set('notes.txt', 'mine');
    await writeBackupToFolder('folder', 'new', now);
    expect([...mockFiles.keys()].sort()).toEqual([
      'hive-backup-2026-12-19-200000.json',
      written,
      'notes.txt',
    ]);
  });

  it('keeps the existing backup when the new one was cut short', async () => {
    mockFiles.set(name, 'old');
    mockFail.cut = true;
    await expect(writeBackupToFolder('folder', 'new', now)).rejects.toThrow('completely');
    expect(Object.fromEntries(mockFiles)).toEqual({ [name]: 'old' });
  });

  it('keeps the existing backup when the new one cannot be written', async () => {
    mockFiles.set(name, 'old');
    mockFail.write = true;
    await expect(writeBackupToFolder('folder', 'new', now)).rejects.toThrow('disk full');
    expect(Object.fromEntries(mockFiles)).toEqual({ [name]: 'old' });
  });

  it('clears a partial file left by an earlier failure', async () => {
    mockFiles.set(`${name}.tmp`, 'partial');
    await writeBackupToFolder('folder', 'new', now);
    expect(Object.fromEntries(mockFiles)).toEqual({ [written]: 'new' });
  });
});

describe('canOpenFolder', () => {
  it('is false once the folder or its permission is gone', () => {
    expect(canOpenFolder('folder')).toBe(true);
    mockFail.list = true;
    expect(canOpenFolder('folder')).toBe(false);
  });
});

describe('readLatestFromFolder', () => {
  it('reads the newest backup', async () => {
    mockFiles.set('hive-backup-2026-12-19.json', 'old');
    mockFiles.set(name, 'new');
    await expect(readLatestFromFolder('folder')).resolves.toBe('new');
  });

  it('passes over a newer file that was cut short', async () => {
    const whole = `{"a":1,"checksum":"${'0'.repeat(64)}"}`;
    mockFiles.set('hive-backup-2026-12-19-080000.json', whole);
    mockFiles.set(written, whole.slice(0, 20));
    await expect(readLatestFromFolder('folder')).resolves.toBe(whole);
  });

  it('refuses a file too large to be a backup without reading it', async () => {
    mockFiles.set(name, '{}');
    mockSizes.set(name, MAX_BACKUP_BYTES + 1);
    await expect(readLatestFromFolder('folder')).rejects.toThrow('too large');
  });
});
