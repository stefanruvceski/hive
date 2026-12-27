// Backing up and restoring for real, on in-memory SQLite; only the files and dialogs are stand-ins.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert, Platform } from 'react-native';

import { closeDb, getDb } from '@/lib/db/client';
import * as snapshots from '@/lib/db/snapshots';
import { openTestDatabase } from '@/lib/db/testing';
import { testDatabases } from '@/lib/db/testing/node-expo-sqlite';
import { healthWeights } from '@/modules/health/data/schema';
import { splitPeople } from '@/modules/split/data/schema';

import * as files from './backup-files';
import { useBackup } from './use-backup';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('./backup-files');

const createdAt = '2026-12-01T10:00:00.000Z';
const addPerson = (name: string) =>
  getDb().insert(splitPeople).values({ id: name, name, createdAt }).run();
const people = () =>
  getDb()
    .select()
    .from(splitPeople)
    .all()
    .map((p) => p.name)
    .sort();

let alert: jest.SpyInstance<void, Parameters<typeof Alert.alert>>;
/** Presses a button of the last dialog, once it is there. */
async function answer(title: string, button: string) {
  await waitFor(() => expect(alert.mock.lastCall?.[0]).toBe(title));
  const press = alert.mock.lastCall?.[2]?.find((b) => b.text === button)?.onPress;
  await act(async () => press?.());
}

async function renderBackup(folder: string | null) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = await renderHook(useBackup, { wrapper, initialProps: folder });
  return result;
}

/** The text the last backup wrote. */
const written = () => jest.mocked(files.writeBackupToFolder).mock.lastCall?.[1] ?? '';

beforeEach(async () => {
  jest.clearAllMocks();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  closeDb();
  testDatabases.clear();
  await openTestDatabase();
});
afterEach(() => jest.restoreAllMocks());

describe('restoring a backup', () => {
  async function backedUp() {
    addPerson('Ana');
    const hook = await renderBackup('file:///b/');
    await act(() => hook.current.backUpNow());
    getDb().delete(splitPeople).run();
    addPerson('Bora');
    jest.mocked(files.pickBackupText).mockResolvedValue(written());
    return hook;
  }

  it('says when the backup was made, and can be undone', async () => {
    const hook = await backedUp();
    await act(() => hook.current.restoreFromFile());
    expect(alert.mock.lastCall?.[1]).toMatch(/made on \d\d\.\d\d\.\d{4} \d\d:\d\d\./);
    await answer('Replace everything in Hive?', 'Replace');
    await waitFor(() => expect(people()).toEqual(['Ana']));

    await waitFor(() => expect(hook.current.canUndoRestore).toBe(true));
    await act(async () => hook.current.undoRestore());
    await answer('Undo the last restore?', 'Undo Restore');
    await waitFor(() => expect(people()).toEqual(['Bora']));
  });

  it('asks again when no safety copy can be made, and changes nothing on Cancel', async () => {
    const hook = await backedUp();
    jest.spyOn(snapshots, 'takeSnapshot').mockImplementation(() => {
      throw new Error('disk full');
    });
    await act(() => hook.current.restoreFromFile());
    await answer('Replace everything in Hive?', 'Replace');
    await answer('Restore without a safety copy?', 'Cancel');

    expect(people()).toEqual(['Bora']);
    await waitFor(() => expect(hook.current.busy).toBe(false));
  });

  it('says which app an older backup knows nothing about, before it is emptied', async () => {
    const hook = await backedUp();
    getDb().insert(healthWeights).values({ date: '2026-12-20', kg: 82, source: 'manual' }).run();
    await act(() => hook.current.restoreFromFile());
    expect(alert.mock.lastCall?.[1]).toContain('It has nothing for Health,');
    expect(alert.mock.lastCall?.[1]).toMatch(/Health, Habits, Money .* are replaced/);
  });

  it('warns about a backup without any data', async () => {
    const hook = await renderBackup('file:///b/');
    // The Home groups are data too.
    getDb().run('DELETE FROM home_groups');
    await act(() => hook.current.backUpNow());
    jest.mocked(files.pickBackupText).mockResolvedValue(written());
    await act(() => hook.current.restoreFromFile());

    expect(alert.mock.lastCall?.[1]).toContain('It is empty');
  });
});

describe('a folder the phone no longer opens', () => {
  const os = Platform.OS;
  afterEach(() => {
    Platform.OS = os;
  });

  it('is chosen again and the backup goes on', async () => {
    jest.mocked(files.writeBackupToFolder).mockRejectedValueOnce(new Error('no access'));
    jest.mocked(files.pickBackupFolder).mockResolvedValue({ uri: 'file:///new/', name: 'new' });
    const hook = await renderBackup('file:///old/');
    await act(() => hook.current.backUpNow());

    expect(files.pickBackupFolder).toHaveBeenCalledTimes(1);
    expect(files.writeBackupToFolder).toHaveBeenLastCalledWith(
      'file:///new/',
      expect.any(String),
      expect.any(Date),
    );
    expect(hook.current.status).toEqual({ kind: 'done', text: 'Backed up to your folder.' });
  });

  it('is not asked for on Android while it still opens: the folder is not the problem', async () => {
    Platform.OS = 'android';
    jest.mocked(files.canOpenFolder).mockReturnValue(true);
    jest.mocked(files.writeBackupToFolder).mockRejectedValueOnce(new Error('disk full'));
    const hook = await renderBackup('content://old');
    await act(() => hook.current.backUpNow());

    expect(files.pickBackupFolder).not.toHaveBeenCalled();
    expect(hook.current.status?.kind).toBe('error');
  });
});
