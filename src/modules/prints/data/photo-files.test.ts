import { File } from 'expo-file-system';
import { ImageManipulator } from 'expo-image-manipulator';

import { forgetPhotos, pickPhotos } from './photo-files';

const mockDelete = jest.fn();
jest.mock('expo-file-system', () => ({
  File: Object.assign(
    jest.fn(() => ({ delete: mockDelete, exists: true })),
    { pickFileAsync: jest.fn() },
  ),
}));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: { manipulate: jest.fn() },
}));

const mockedManipulate = jest.mocked(ImageManipulator.manipulate);
const pickedFiles = (...uris: string[]) =>
  jest
    .mocked(File.pickFileAsync)
    .mockResolvedValue({ canceled: false, result: uris.map((uri) => ({ uri })) } as never);

beforeEach(() => {
  jest.clearAllMocks();
  mockedManipulate.mockImplementation((source) => {
    const render = async () => {
      if (source === 'content://broken') throw new Error('decode failed');
      return { saveAsync: async () => ({ uri: `copy of ${source}`, width: 3000, height: 4000 }) };
    };
    return { renderAsync: render } as never;
  });
});

describe('pickPhotos', () => {
  it('is null when the user cancels', async () => {
    jest.mocked(File.pickFileAsync).mockResolvedValue({ canceled: true, result: null } as never);

    await expect(pickPhotos(9)).resolves.toBeNull();
  });

  it('keeps a large copy to print and a small one for the screen', async () => {
    pickedFiles('content://1');
    const picked = await pickPhotos(9);

    expect(picked).toMatchObject({
      leftOut: 0,
      photos: [
        {
          uri: 'copy of content://1',
          preview: 'copy of copy of content://1',
          width: 3000,
          height: 4000,
        },
      ],
    });
    expect(mockedManipulate.mock.calls.map(([, options]) => options?.maxWidth)).toEqual([
      4096, 1200,
    ]);
  });

  it('reads several smaller, so nine fit in the memory', async () => {
    pickedFiles('content://1', 'content://2');
    await pickPhotos(9);

    expect(mockedManipulate).toHaveBeenCalledWith('content://2', {
      maxWidth: 2400,
      maxHeight: 2400,
    });
  });

  it('goes on without a photo it cannot open, and counts what is left out', async () => {
    pickedFiles('content://1', 'content://broken', 'content://3', 'content://4');
    const picked = await pickPhotos(3);

    expect(picked?.photos.map(({ uri }) => uri)).toEqual([
      'copy of content://1',
      'copy of content://3',
    ]);
    expect(picked?.leftOut).toBe(2);
  });
});

it('deletes both copies', () => {
  forgetPhotos([{ id: 'a', uri: 'file:///a', preview: 'file:///b', width: 1, height: 1 }]);

  expect(mockDelete).toHaveBeenCalledTimes(2);
});
