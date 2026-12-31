import { File } from 'expo-file-system';

import { downloadFile, uploadFile } from './transfer';

jest.mock('expo-file-system', () => ({
  UploadType: { BINARY_CONTENT: 0 },
  File: Object.assign(jest.fn(), { downloadFileAsync: jest.fn() }),
}));

type Progress = (data: { bytesWritten: number; totalBytes: number }) => void;
const download = jest.mocked(File.downloadFileAsync);
const upload = jest.fn();
const file = { upload } as unknown as File;
const target = {} as File;
const url = 'https://storage.example.com/a.epub';
const options = { headers: { Authorization: 'secret' }, mimeType: 'application/epub+zip' };

beforeEach(() => jest.clearAllMocks());

it('uploads the file as it is, with progress, and says nothing about a refusal but its status', async () => {
  const onProgress = jest.fn();
  upload.mockImplementation(async (_url, { onProgress: report }) => {
    report({ bytesSent: 5, totalBytes: 10 });
    report({ bytesSent: 5, totalBytes: 0 });
    return { status: 200, body: '' };
  });
  await uploadFile(url, file, { ...options, onProgress });
  expect(onProgress.mock.calls).toEqual([[0.5]]);
  expect(upload.mock.calls[0]?.[1]).toMatchObject({
    httpMethod: 'PUT',
    headers: { Authorization: 'secret', 'Content-Type': 'application/epub+zip' },
  });

  upload.mockResolvedValue({ status: 403, body: 'secret details' });
  await expect(uploadFile(url, file, options)).rejects.toMatchObject({
    status: 403,
    message: 'PUT storage.example.com failed',
  });
});

it.each(['http://example.com/a', 'file:///data/hive.db', 'nonsense'])(
  'goes only over https, not to %s',
  async (address) => {
    await expect(uploadFile(address, file, options)).rejects.toThrow('https');
    await expect(downloadFile(address, target, { maxBytes: 10 })).rejects.toThrow('https');
    expect(upload).not.toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();
  },
);

/** A server that sends `sizes` one after another, and stops when it is told to. */
const sending = (sizes: number[], totalBytes: number) =>
  download.mockImplementation(async (_url, _to, given) => {
    const { signal, onProgress } = given as { signal: AbortSignal; onProgress: Progress };
    for (const bytesWritten of sizes) {
      if (signal.aborted) throw new Error('aborted');
      onProgress({ bytesWritten, totalBytes });
    }
    if (signal.aborted) throw new Error('aborted');
    return target;
  });

it('downloads with progress', async () => {
  const onProgress = jest.fn();
  sending([5, 10], 10);
  await expect(downloadFile(url, target, { maxBytes: 10, onProgress })).resolves.toBe(target);
  expect(onProgress.mock.calls).toEqual([[0.5], [1]]);
});

it.each([
  ['says it is', [1], 1000],
  ['turns out to be', [5, 11, 20], -1],
])('stops when the file %s too large', async (_name, sizes, total) => {
  sending(sizes, total);
  await expect(downloadFile(url, target, { maxBytes: 10 })).rejects.toThrow('too large');
});

it('stops when the caller does', async () => {
  const stop = new AbortController();
  stop.abort();
  sending([1], 1);
  await expect(downloadFile(url, target, { maxBytes: 10, signal: stop.signal })).rejects.toThrow(
    'aborted',
  );
});
