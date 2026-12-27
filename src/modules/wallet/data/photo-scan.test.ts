import { scanFromURLAsync } from 'expo-camera';
import { File } from 'expo-file-system';
import { ImageManipulator } from 'expo-image-manipulator';

import { scanPhoto } from './photo-scan';

const mockDeleted: string[] = [];
jest.mock('expo-camera', () => ({ scanFromURLAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({
  File: Object.assign(
    jest.fn((uri: string) => ({ uri, exists: true, delete: () => mockDeleted.push(uri) })),
    { pickFileAsync: jest.fn() },
  ),
}));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: { manipulate: jest.fn() },
}));

const scan = jest.mocked(scanFromURLAsync);
const pick = (size: number) =>
  jest
    .mocked(File.pickFileAsync)
    .mockResolvedValue({ canceled: false, result: { uri: 'content://photo', size } } as never);
const ean = [{ type: 32, data: '4006381333931', raw: '4006381333931' }] as never;
const code = { type: 'ean13', data: '4006381333931' };
const released = jest.fn();
const saveAsync = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  mockDeleted.length = 0;
  jest.mocked(ImageManipulator.manipulate).mockImplementation((_, options) => {
    saveAsync.mockResolvedValue({ uri: `file:///copy-${options?.maxWidth}.jpg` });
    const image = { saveAsync, release: released };
    return { renderAsync: async () => image, release: released } as never;
  });
});

describe('scanPhoto', () => {
  it('is null when the user cancels, and reads nothing', async () => {
    jest.mocked(File.pickFileAsync).mockResolvedValue({ canceled: true, result: null } as never);

    await expect(scanPhoto(['qr'])).resolves.toBeNull();
    expect(scan).not.toHaveBeenCalled();
  });

  it('reads a screenshot as it is, and leaves the file of the user alone', async () => {
    pick(400_000);
    scan.mockResolvedValue(ean);

    await expect(scanPhoto(['ean13', 'qr'])).resolves.toEqual({ code });
    expect(scan.mock.calls).toEqual([['content://photo', ['ean13', 'qr']]]);
    expect(ImageManipulator.manipulate).not.toHaveBeenCalled();
    expect(mockDeleted).toEqual([]);
  });

  it('reads a camera photo from one small copy, then deletes it and frees its pixels', async () => {
    pick(5_000_000);
    scan.mockResolvedValue(ean);

    await expect(scanPhoto(['ean13'])).resolves.toEqual({ code });
    expect(scan.mock.calls).toEqual([['file:///copy-2048.jpg', ['ean13']]]);
    expect(mockDeleted).toEqual(['file:///copy-2048.jpg']);
    expect(released).toHaveBeenCalledTimes(2);
  });

  it('looks again in a larger copy for a small code, and never at the whole photo', async () => {
    pick(5_000_000);
    scan.mockResolvedValueOnce([]).mockResolvedValueOnce(ean);

    await expect(scanPhoto(['ean13'])).resolves.toEqual({ code });
    expect(scan.mock.calls.map(([uri]) => uri)).toEqual([
      'file:///copy-2048.jpg',
      'file:///copy-4096.jpg',
    ]);
    expect(mockDeleted).toEqual(['file:///copy-2048.jpg', 'file:///copy-4096.jpg']);
  });

  it('treats a file of unknown size as a large one, and says when there is no code', async () => {
    pick(0);
    scan.mockResolvedValue([]);

    await expect(scanPhoto(['qr'])).resolves.toEqual({ code: null });
    expect(scan).toHaveBeenCalledTimes(2);
  });

  it('rejects for a picture that cannot be opened, and leaves no copy or pixels behind', async () => {
    pick(5_000_000);
    scan.mockRejectedValue(new Error('decode failed'));
    await expect(scanPhoto(['qr'])).rejects.toThrow('decode failed');
    expect(mockDeleted).toEqual(['file:///copy-2048.jpg']);

    released.mockClear();
    jest.mocked(ImageManipulator.manipulate).mockImplementation(() => {
      saveAsync.mockRejectedValue(new Error('no space left'));
      const image = { saveAsync, release: released };
      return { renderAsync: async () => image, release: released } as never;
    });
    await expect(scanPhoto(['qr'])).rejects.toThrow('no space left');
    expect(released).toHaveBeenCalledTimes(2);
  });
});
