import { File } from 'expo-file-system';
import {
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
} from 'expo-image-picker';

import { openTestDatabase } from '@/lib/db/testing';
import { testFiles } from '@/lib/db/testing/fake-expo-file-system';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import { itemFile, withSource } from './files';
import { forgetGhost, useDrawGhost, useSaveGhost } from './ghost-queries';
import { useShelf } from './shelf-queries';
import { GHOST_PAGES } from '../domain/ghost';
import { readZip } from '../domain/zip';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('expo-image-manipulator', () => jest.requireActual('./testing/fake-images'));
jest.mock('expo-image-picker', () => ({
  CameraType: { back: 'back' },
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
}));

const PHOTO = '/data/cache/ImagePicker/me.jpg';
const taken = { canceled: false, assets: [{ uri: `file://${PHOTO}` }] } as never;
const cached = () => [...testFiles.keys()].filter((path) => path.startsWith('/data/cache/'));

beforeEach(async () => {
  jest.clearAllMocks();
  testFiles.clear();
  testFiles.set(PHOTO, 'photo');
  await openTestDatabase();
});

it('draws the pages, makes a book that gives nothing away, and leaves no photo behind', async () => {
  jest.mocked(launchImageLibraryAsync).mockResolvedValue(taken);
  const pages = await runMutation(useDrawGhost, 'library' as const);
  expect(pages).toHaveLength(GHOST_PAGES);
  expect(testFiles.has(PHOTO)).toBe(false);

  const id = await runMutation(useSaveGhost, { pages: pages ?? [], message: ' Boo, <you> ' });
  const [item] = await readQuery(useShelf);
  expect(item).toMatchObject({ id, title: 'Fog', author: '', format: 'epub' });
  const names = await withSource(itemFile(item?.file ?? ''), async (source) =>
    (await readZip(source)).map(({ name }) => name),
  );
  expect(names.filter((name) => name.endsWith('.png'))).toHaveLength(GHOST_PAGES);
  // The pages in one chapter, the last words in another.
  expect(names.filter((name) => /c\d+\.xhtml$/.test(name))).toHaveLength(2);
  expect(cached()).toEqual([]);
});

it('does nothing when no photo was taken, and keeps a photo that is not Hive’s', async () => {
  jest.mocked(launchImageLibraryAsync).mockResolvedValue({ canceled: true, assets: null });
  await expect(runMutation(useDrawGhost, 'library' as const)).resolves.toBeNull();
  testFiles.set('content://media/1', 'photo');
  const kept = { canceled: false, assets: [{ uri: 'content://media/1' }] } as never;
  jest.mocked(launchImageLibraryAsync).mockResolvedValue(kept);
  await runMutation(useDrawGhost, 'library' as const);
  expect(testFiles.has('content://media/1')).toBe(true);
  forgetGhost();
  expect(new File(PHOTO).exists).toBe(true);
});

it('asks for the camera, and says so when it may not', async () => {
  jest.mocked(requestCameraPermissionsAsync).mockResolvedValue({ granted: false } as never);
  await expect(runMutation(useDrawGhost, 'camera' as const)).rejects.toMatchObject({
    problem: 'no-camera',
  });
  expect(launchCameraAsync).not.toHaveBeenCalled();
  jest.mocked(requestCameraPermissionsAsync).mockResolvedValue({ granted: true } as never);
  jest.mocked(launchCameraAsync).mockResolvedValue(taken);
  await expect(runMutation(useDrawGhost, 'camera' as const)).resolves.toHaveLength(GHOST_PAGES);
});
