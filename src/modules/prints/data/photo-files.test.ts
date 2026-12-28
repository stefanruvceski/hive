import { File } from 'expo-file-system';
import { ImageManipulator } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

import { forgetPhotos, openSharedPhotos, pickPhotoFiles, pickPhotos } from './photo-files';
import { sharedPhotos } from './shared-photos';

const mockDelete = jest.fn();
jest.mock('expo-file-system', () => ({
  File: Object.assign(
    jest.fn((uri: string) => ({ delete: () => mockDelete(uri), exists: true })),
    { pickFileAsync: jest.fn() },
  ),
}));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: { manipulate: jest.fn() },
}));

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('./shared-photos', () => ({ sharedPhotos: jest.fn() }));

const mockedManipulate = jest.mocked(ImageManipulator.manipulate);

// Three ways in, one way of keeping what came: each source is set up to hand over the same photos.
const sources = [
  {
    from: 'the photo library',
    open: pickPhotos,
    gives: (...uris: string[]) =>
      jest
        .mocked(launchImageLibraryAsync)
        .mockResolvedValue({ canceled: false, assets: uris.map((uri) => ({ uri })) } as never),
    nothing: () =>
      jest
        .mocked(launchImageLibraryAsync)
        .mockResolvedValue({ canceled: true, assets: null } as never),
  },
  {
    from: 'Files',
    open: pickPhotoFiles,
    gives: (...uris: string[]) =>
      jest
        .mocked(File.pickFileAsync)
        .mockResolvedValue({ canceled: false, result: uris.map((uri) => ({ uri })) } as never),
    nothing: () =>
      jest.mocked(File.pickFileAsync).mockResolvedValue({ canceled: true, result: null } as never),
  },
  {
    from: 'another app',
    open: (room: number) => openSharedPhotos('share-1', room),
    gives: (...uris: string[]) => jest.mocked(sharedPhotos).mockReturnValue(uris),
    nothing: () => jest.mocked(sharedPhotos).mockReturnValue(null),
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  mockedManipulate.mockImplementation((source) => {
    const render = async () => {
      if (String(source).endsWith('broken')) throw new Error('decode failed');
      return { saveAsync: async () => ({ uri: `copy of ${source}`, width: 3000, height: 4000 }) };
    };
    return { renderAsync: render } as never;
  });
});

describe.each(sources)('photos from $from', ({ open, gives, nothing }) => {
  it('are null when there are none: the user cancelled, or nothing was shared', async () => {
    nothing();

    await expect(open(9)).resolves.toBeNull();
  });

  it('are kept as a large copy to print and a small one for the screen', async () => {
    gives('content://1');
    const picked = await open(9);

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

  it('are read smaller when there are several, so nine fit in the memory', async () => {
    gives('content://1', 'content://2');
    await open(9);

    expect(mockedManipulate).toHaveBeenCalledWith('content://2', {
      maxWidth: 2400,
      maxHeight: 2400,
    });
  });

  it('leave out one that cannot be opened, or that there is no room for, and count it', async () => {
    gives('content://1', 'content://broken', 'content://3', 'content://4');
    const picked = await open(3);

    expect(picked?.photos.map(({ uri }) => uri)).toEqual([
      'copy of content://1',
      'copy of content://3',
    ]);
    expect(picked?.leftOut).toBe(2);
  });
});

describe('the photo library', () => {
  it('is asked for as many as there is room for, in the order they are tapped', async () => {
    sources[0]?.gives('file:///picker/1.heic');
    await pickPhotos(4);

    expect(launchImageLibraryAsync).toHaveBeenCalledWith({
      mediaTypes: 'images',
      allowsMultipleSelection: true,
      selectionLimit: 4,
      orderedSelection: true,
    });
  });

  it('leaves nothing of its own behind, also of a photo that cannot be opened', async () => {
    sources[0]?.gives('file:///picker/1.jpg', 'file:///broken');
    const picked = await pickPhotos(9);

    expect(picked?.photos).toHaveLength(1);
    expect(mockDelete.mock.calls.flat()).toEqual(['file:///picker/1.jpg', 'file:///broken']);
  });
});

it.each(sources)('never deletes the photo itself, from $from', async ({ open, gives }) => {
  gives('content://media/1');
  await open(9);

  expect(mockDelete).not.toHaveBeenCalled();
});

it('deletes both copies', () => {
  forgetPhotos([{ id: 'a', uri: 'file:///a', preview: 'file:///b', width: 1, height: 1 }]);

  expect(mockDelete).toHaveBeenCalledTimes(2);
});
