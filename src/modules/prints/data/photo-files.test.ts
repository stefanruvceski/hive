import { File } from 'expo-file-system';
import { ImageManipulator } from 'expo-image-manipulator';

import { pickPhoto, renderPage } from './photo-files';
import { pageFor, turned } from '../domain/papers';

const mockBytes = Uint8Array.of(0xff, 0xd8);
const mockDelete = jest.fn();
jest.mock('expo-file-system', () => {
  const MockFile = Object.assign(
    jest.fn(() => ({ bytes: async () => mockBytes, delete: mockDelete, exists: true })),
    { pickFileAsync: jest.fn() },
  );
  return { File: MockFile };
});
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: { manipulate: jest.fn() },
}));

/** Records what is done to the picture, in order. */
function pictures() {
  const steps: unknown[] = [];
  const context = {
    crop: (rect: unknown) => (steps.push(['crop', rect]), context),
    resize: (size: unknown) => (steps.push(['resize', size]), context),
    rotate: (degrees: number) => (steps.push(['rotate', degrees]), context),
    renderAsync: async () => ({
      saveAsync: async () => ({ uri: 'file:///cache/out.jpg', width: 3000, height: 4000 }),
    }),
  };
  jest.mocked(ImageManipulator.manipulate).mockReturnValue(context as never);
  return steps;
}

beforeEach(() => jest.clearAllMocks());

describe('pickPhoto', () => {
  it('is null when the user cancels', async () => {
    jest.mocked(File.pickFileAsync).mockResolvedValue({ canceled: true, result: null } as never);

    await expect(pickPhoto()).resolves.toBeNull();
  });

  it('reads a huge photo at a size that fits in the memory', async () => {
    pictures();
    const result = { uri: 'content://media/1' };
    jest.mocked(File.pickFileAsync).mockResolvedValue({ canceled: false, result } as never);

    await expect(pickPhoto()).resolves.toEqual({
      uri: 'file:///cache/out.jpg',
      width: 3000,
      height: 4000,
    });
    expect(ImageManipulator.manipulate).toHaveBeenCalledWith('content://media/1', {
      maxWidth: 4096,
      maxHeight: 4096,
    });
  });
});

describe('renderPage', () => {
  const photo = { uri: 'file:///a.jpg', width: 4000, height: 3000 };
  const rect = { originX: 0, originY: 149, width: 4000, height: 2702 };

  it('cuts, sizes and turns a wide photo, so the printer always gets an upright page', async () => {
    const steps = pictures();
    const page = turned(pageFor('postcard', 'borderless'));

    await expect(renderPage(photo, rect, page, true)).resolves.toEqual(mockBytes);
    expect(steps).toEqual([
      ['crop', rect],
      ['resize', { width: 1748, height: 1181 }],
      ['rotate', 90],
    ]);
    expect(mockDelete).toHaveBeenCalledTimes(1);
  });
});
