import { MAX_BACKUP_BYTES, readLatestFromFolder, writeBackupToFolder } from './backup-files';

// A folder in memory: expo-file-system has no Jest implementation.
const mockFiles = new Map<string, string>();
const mockFail = { write: false };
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
      mockFiles.set(this.name, text);
    }
    delete() {
      mockFiles.delete(this.name);
    }
    rename(next: string) {
      mockFiles.set(next, mockFiles.get(this.name) ?? '');
      mockFiles.delete(this.name);
      this.name = next;
    }
  }
  class Directory {
    list() {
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
const name = 'hive-backup-2026-12-20.json';

beforeEach(() => {
  mockFiles.clear();
  mockSizes.clear();
  mockFail.write = false;
});

describe('writeBackupToFolder', () => {
  it('replaces the backup of the same day', async () => {
    mockFiles.set(name, 'old');
    await writeBackupToFolder('folder', 'new', now);
    expect(Object.fromEntries(mockFiles)).toEqual({ [name]: 'new' });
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
    expect(Object.fromEntries(mockFiles)).toEqual({ [name]: 'new' });
  });
});

describe('readLatestFromFolder', () => {
  it('reads the newest backup', async () => {
    mockFiles.set('hive-backup-2026-12-19.json', 'old');
    mockFiles.set(name, 'new');
    await expect(readLatestFromFolder('folder')).resolves.toBe('new');
  });

  it('refuses a file too large to be a backup without reading it', async () => {
    mockFiles.set(name, '{}');
    mockSizes.set(name, MAX_BACKUP_BYTES + 1);
    await expect(readLatestFromFolder('folder')).rejects.toThrow('too large');
  });
});
