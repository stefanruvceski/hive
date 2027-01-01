import { launchCameraAsync, requestCameraPermissionsAsync } from 'expo-image-picker';

import { askClaude, hasClaudeKey } from '@/lib/claude';
import { openTestDatabase } from '@/lib/db/testing';
import { testFiles } from '@/lib/db/testing/fake-expo-file-system';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import { itemFile, withSource } from './files';
import { useAskMystery, useHasClaude, useMakeMystery, useTakePhoto } from './mystery-queries';
import { forgetPhoto } from './photo';
import { useShelf } from './shelf-queries';
import { pictures } from './testing/fake-images';
import { GHOST_PAGES } from '../domain/ghost';
import { mysteryCases } from '../domain/mystery-cases';
import { readZip } from '../domain/zip';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('expo-image-manipulator', () => jest.requireActual('./testing/fake-images'));
jest.mock('@/lib/claude');
// Small pages: what is on them is for the tests of ghost.ts and line-up.ts.
jest.mock('../domain/ghost', () => ({
  ...jest.requireActual('../domain/ghost'),
  GHOST: { width: 48, height: 64 },
}));
jest.mock('expo-image-picker', () => ({
  CameraType: { back: 'back' },
  launchCameraAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
}));

const photo = (name: string) => `/data/cache/ImagePicker/${name}.jpg`;
const players = ['Ana', ' Marko ', 'Mila', 'Jovan'].map((name) => ({
  id: name,
  name,
  photo: `file://${photo(name.trim())}`,
}));
const make = (stop = new AbortController(), onProgress = jest.fn()) =>
  runMutation(useMakeMystery, {
    mystery: mysteryCases.svadba,
    players,
    signal: stop.signal,
    onProgress,
  });

beforeEach(async () => {
  jest.clearAllMocks();
  testFiles.clear();
  pictures.open = 0;
  for (const { name } of players) testFiles.set(photo(name.trim()), name);
  await openTestDatabase();
});

it('makes a book of the people at the table and puts it on the shelf', async () => {
  const onProgress = jest.fn();
  const id = await make(undefined, onProgress);
  const [item] = await readQuery(useShelf);
  expect(item).toMatchObject({ id, title: 'Tišina na svadbi', format: 'epub' });
  expect(item?.cover).toBeTruthy();
  const names = await withSource(itemFile(item?.file ?? ''), async (source) =>
    (await readZip(source)).map(({ name }) => name),
  );
  // The line-up, a face for each secret, and the fog the murderer comes out of.
  const drawings = names.filter((name) => name.endsWith('.png'));
  expect(drawings).toHaveLength(1 + players.length + GHOST_PAGES);
  // Line-up, story, rules, three pages each, investigation, three clues, two to vote, fog, the end.
  expect(names.filter((name) => /c\d+\.xhtml$/.test(name))).toHaveLength(3 + 12 + 1 + 3 + 2 + 2);
  const shares = onProgress.mock.calls.map(([share]) => share);
  expect(shares).toEqual([...shares].sort((a, b) => a - b));
  expect(shares.at(-1)).toBe(1);
  expect(pictures.open).toBe(0);
  // The photos stay for another case with the same people, until the screen forgets them.
  expect([...testFiles.keys()].filter((path) => path.startsWith('/data/cache/'))).toEqual(
    players.map(({ name }) => photo(name.trim())),
  );
  for (const player of players) forgetPhoto(player.photo);
  expect([...testFiles.keys()].filter((path) => path.startsWith('/data/cache/'))).toEqual([]);
});

it('stops when asked and leaves no book', async () => {
  const stop = new AbortController();
  const stopping = make(
    stop,
    jest.fn((share: number) => share > 0.5 && stop.abort()),
  );
  await expect(stopping).rejects.toMatchObject({ name: 'AbortError' });
  expect(await readQuery(useShelf)).toEqual([]);
  expect([...testFiles.keys()].filter((path) => path.includes('books-ghost'))).toEqual([]);
});

it('takes one photo, and asks Claude with the wish only', async () => {
  jest.mocked(requestCameraPermissionsAsync).mockResolvedValue({ granted: true } as never);
  jest
    .mocked(launchCameraAsync)
    .mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///a.jpg' }] } as never);
  await expect(runMutation(useTakePhoto, 'camera' as const)).resolves.toBe('file:///a.jpg');

  jest.mocked(hasClaudeKey).mockResolvedValue(true);
  expect(await readQuery(useHasClaude)).toBe(true);
  jest.mocked(askClaude).mockResolvedValue('{}');
  await expect(runMutation(useAskMystery, 'Na splavu')).resolves.toBe('{}');
  const [, prompt, model] = jest.mocked(askClaude).mock.calls[0] ?? [];
  expect(prompt).toContain('What the group wants: Na splavu');
  expect(model).toBe('');
});
