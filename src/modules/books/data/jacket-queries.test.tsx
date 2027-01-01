import { File } from 'expo-file-system';

import { openTestDatabase } from '@/lib/db/testing';
import { testFiles } from '@/lib/db/testing/fake-expo-file-system';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import { itemFile } from './files';
import { forgetJackets, type JacketPlan, useJacket, useMakeJacket } from './jacket-queries';
import { useShelf } from './shelf-queries';
import { pictures } from './testing/fake-images';
import { decodePng } from '../domain/png';
import { fromBase64 } from '../domain/testing/bytes';
import { mobi } from '../domain/testing/kindle-books';
import { SCREEN } from '../domain/wallpaper';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('expo-image-manipulator', () => jest.requireActual('./testing/fake-images'));

const keep = (name: string, bytes: Uint8Array) =>
  testFiles.set(
    `/data/document/kept/books/${name}`,
    Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''),
  );
const plan = (over: Partial<JacketPlan['item']> = {}): JacketPlan => ({
  item: { id: 'b1', title: 'Seobe', author: 'Miloš Crnjanski', file: 'b1.mobi', format: 'mobi', ...over }, // prettier-ignore
  look: 'book',
  turn: 0,
});
const cached = () => [...testFiles.keys()].filter((path) => path.startsWith('/data/cache/'));

beforeEach(async () => {
  testFiles.clear();
  Object.assign(pictures, { width: 600, height: 900, broken: false, steps: [], open: 0 });
  keep('b1.mobi', fromBase64(mobi));
  await openTestDatabase();
});

it('shows the cover that is in the book, and draws one when there is none', async () => {
  const own = await readQuery(() => useJacket(plan()));
  expect(own?.isMade).toBe(false);
  expect(decodePng(await new File(own?.uri ?? '').bytes())).toMatchObject(SCREEN);
  expect(pictures.open).toBe(0);

  expect((await readQuery(() => useJacket({ ...plan(), look: 'made' })))?.isMade).toBe(true);
  keep('b2.txt', new TextEncoder().encode('Bio jednom jedan kralj.'));
  const text = plan({ id: 'b2', file: 'b2.txt', format: 'txt' });
  expect((await readQuery(() => useJacket(text)))?.isMade).toBe(true);
  // A cover that can't be opened, and a book without its file.
  pictures.broken = true;
  expect((await readQuery(() => useJacket(plan({ id: 'b3' }))))?.isMade).toBe(true);
  expect((await readQuery(() => useJacket(plan({ id: 'b4', file: 'gone.epub' }))))?.isMade).toBe(
    true,
  );

  expect(cached()).toHaveLength(5);
  forgetJackets();
  expect(cached()).toEqual([]);
  testFiles.clear();
  expect(forgetJackets).not.toThrow();
});

it('puts the picture on the shelf, once for the same one', async () => {
  const made: JacketPlan = { ...plan(), look: 'made' };
  const id = await runMutation(useMakeJacket, made);
  expect(await runMutation(useMakeJacket, made)).toBe(id);
  const shelf = await readQuery(useShelf);
  expect(shelf).toHaveLength(1);
  expect(shelf?.[0]).toMatchObject({
    id,
    kind: 'picture',
    title: 'Cover: Seobe',
    author: 'Miloš Crnjanski',
  });
  expect(decodePng(await itemFile(shelf?.[0]?.file ?? '').bytes())).toMatchObject(SCREEN);
  expect(cached()).toEqual([]);
});
