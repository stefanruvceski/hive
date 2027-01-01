import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { strFromU8, unzipSync } from 'fflate';

import { testFiles } from '@/lib/db/testing/fake-expo-file-system';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import { useMakePocketBook, usePocketDrawing } from './pocket-queries';
import { listExercises } from '../domain/library-search';
import { pocketWorkout } from '../domain/pocket-book';
import { testData } from '../domain/test-data';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-keep-awake', () => jest.requireActual('../screens/testing-mocks').mockKeepAwake());
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));

const BOOK = '/data/cache/pocket-book/workout.epub';
const planned = pocketWorkout(testData(), '2026-12-22', listExercises([]));
if (!planned) throw new Error('no legs on Tuesday');
const [squat, ...others] = planned.exercises;
if (!squat) throw new Error('no squat');
const plank = { ...squat, name: 'Plank', figure: 'bw-plank', exerciseId: 'bw-plank' };
const own = { ...squat, name: 'My <own>', figure: null, exerciseId: 'own-1' };
const workout = { ...planned, exercises: [squat, plank, own] };

beforeEach(() => {
  jest.clearAllMocks();
  testFiles.clear();
});

it('makes a book with a drawing for each exercise', async () => {
  expect(others.length).toBeGreaterThan(2);
  const onProgress = jest.fn();
  const { signal } = new AbortController();
  const uri = await runMutation(useMakePocketBook, { workout, signal, onProgress });
  expect(uri).toBe(`file://${BOOK}`);
  expect(activateKeepAwakeAsync).toHaveBeenCalledTimes(1);
  expect(deactivateKeepAwake).toHaveBeenCalledTimes(1);
  const files = unzipSync(
    Uint8Array.from(testFiles.get(BOOK) ?? '', (letter) => letter.charCodeAt(0)),
  );
  const text = (name: string) => strFromU8(files[`OEBPS/${name}`] ?? new Uint8Array());
  // A squat and a plank; an own exercise has none.
  expect(Object.keys(files).filter((name) => name.endsWith('.png'))).toHaveLength(2);
  expect(text('book.opf')).toContain('<dc:title>Legs, ');
  expect(text('book.opf')).toContain('properties="cover-image"');
  expect([...text('nav.xhtml').matchAll(/<li><a[^>]*>([^<]*)/g)].map(([, name]) => name)).toEqual([
    'Legs',
    'Goblet squat',
    'Plank',
    'My &lt;own&gt;',
  ]);
  expect(text('c3.xhtml').match(/src="[^"]*"/g)).toEqual(['src="p1.png"']);
  expect(onProgress.mock.calls.flat()).toEqual([1 / 3, 2 / 3, 1]);
});

it('stops when asked', async () => {
  const stop = new AbortController();
  const input = { workout, signal: stop.signal, onProgress: () => stop.abort() };
  await expect(runMutation(useMakePocketBook, input)).rejects.toMatchObject({ name: 'AbortError' });
});

it('draws an exercise for the screen, and none for an exercise it does not know', async () => {
  const uri = await readQuery(() => usePocketDrawing('bw-plank', 16));
  expect(uri).toBe('file:///data/cache/pocket-preview/bw-plank-16.png');
  expect(testFiles.get(uri?.slice(7) ?? '')).toMatch(/^.PNG/);
  expect(await readQuery(() => usePocketDrawing('gone', 16))).toBeNull();
});
