import { ImageManipulator } from 'expo-image-manipulator';
import { shareAsync } from 'expo-sharing';

import { testFiles } from '@/lib/db/testing/fake-expo-file-system';

import {
  deletePictures,
  keepPicture,
  keptPictures,
  pageOf,
  printsWithFiles,
  sharePicture,
} from './picture-files';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: { manipulate: jest.fn() },
}));

const page = Uint8Array.of(0xff, 0xd8, 0x01);
const crop = jest.fn();
const rotate = jest.fn();
const render = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  testFiles.clear();
  const context = { crop, rotate, renderAsync: render, release: jest.fn() };
  crop.mockReturnValue(context);
  rotate.mockReturnValue(context);
  render.mockResolvedValue({
    release: jest.fn(),
    saveAsync: async () => {
      testFiles.set('/data/cache/view.jpg', 'view');
      return { uri: 'file:///data/cache/view.jpg' };
    },
  });
  jest.mocked(ImageManipulator.manipulate).mockReturnValue(context as never);
});

it('keeps the page as it was sent, and what stayed on the paper to look at', async () => {
  await keepPicture('j1', page, { paper: 'postcard', finish: 'borderless', sideways: false });

  await expect(pageOf('j1')).resolves.toEqual(page);
  // The borders the printer cuts off, as in domain/papers.ts.
  expect(crop).toHaveBeenCalledWith({ originX: 41, originY: 55, width: 1099, height: 1638 });
  expect(rotate).not.toHaveBeenCalled();
  expect([...keptPictures()]).toEqual([['j1', 'file:///data/document/kept/prints/j1.view.jpg']]);
  expect(testFiles.has('/data/cache/view.jpg')).toBe(false);
});

it('turns a sheet that lay on its side back, and takes all of one with a border', async () => {
  await keepPicture('j1', page, { paper: 'postcard', finish: 'border', sideways: true });

  expect(crop).toHaveBeenCalledWith(expect.objectContaining({ originX: 0, originY: 0 }));
  expect(rotate).toHaveBeenCalledWith(-90);
});

it('shares the picture, and deletes both files of a print', async () => {
  for (const id of ['j1', 'j2']) {
    await keepPicture(id, page, { paper: 'l', finish: 'border', sideways: false });
  }
  await sharePicture('j1');
  expect(shareAsync).toHaveBeenCalledWith(
    'file:///data/document/kept/prints/j1.view.jpg',
    expect.objectContaining({ mimeType: 'image/jpeg' }),
  );

  deletePictures(['j1', 'never-there']);
  expect(printsWithFiles()).toEqual(['j2']);
  await expect(pageOf('j1')).resolves.toBeNull();
});

it('counts a page whose picture was never finished as a file to tidy, not as a picture', async () => {
  render.mockRejectedValueOnce(new Error('out of memory'));
  await expect(
    keepPicture('j1', page, { paper: 'l', finish: 'border', sideways: false }),
  ).rejects.toThrow('out of memory');

  expect(printsWithFiles()).toEqual(['j1']);
  expect(keptPictures().size).toBe(0);
});
