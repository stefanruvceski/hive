import { requireOptionalNativeModule } from 'expo';

import { canReachReaders, findReaders, type ReaderFile, sendToReader } from './local-reader';

jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn() }));
const mockedModule = jest.mocked(requireOptionalNativeModule);

const file: ReaderFile = {
  host: '192.168.1.30',
  uri: 'file:///data/kept/books/a.epub',
  name: 'Seobe.epub',
  type: 'book',
};

it('says that a phone without the native part (iOS) can’t', async () => {
  mockedModule.mockReturnValue(null);
  expect(canReachReaders()).toBe(false);
  await expect(findReaders()).rejects.toMatchObject({ kind: 'unsupported' });
  await expect(sendToReader(file)).rejects.toMatchObject({ kind: 'unsupported' });
});

describe('a phone with it', () => {
  const find = jest.fn();
  const upload = jest.fn();
  const cancel = jest.fn();
  const remove = jest.fn();
  let report: (event: { id: string; sent: number }) => void = () => undefined;
  const addListener = jest.fn((_name: string, listener: typeof report) => {
    report = listener;
    return { remove };
  });
  beforeEach(() => {
    jest.clearAllMocks();
    mockedModule.mockReturnValue({ find, upload, cancel, addListener });
    upload.mockResolvedValue(undefined);
  });

  it('lists the readers and drops what is not one', async () => {
    const picco = { name: 'Picco', host: '192.168.1.30' };
    find.mockResolvedValue([picco, { name: 'broken' }, null]);
    await expect(findReaders()).resolves.toEqual([picco]);
    find.mockResolvedValue(null);
    await expect(findReaders()).resolves.toEqual([]);
  });

  it('looks long enough for a sleepy reader, and says when it heard one without an address', async () => {
    find.mockRejectedValue(Object.assign(new Error('x'), { code: 'ERR_READER_HIDDEN' }));
    await expect(findReaders()).rejects.toMatchObject({ kind: 'hidden' });
    expect(find.mock.calls[0]?.[0]).toBeGreaterThanOrEqual(25_000);
  });

  it('sends a file, and hears only of its own progress', async () => {
    const onProgress = jest.fn();
    upload.mockImplementation(async (id: string) => {
      report({ id, sent: 0.5 });
      report({ id: 'another', sent: 0.9 });
    });
    await sendToReader({ ...file, type: 'picture', onProgress });

    expect(upload).toHaveBeenCalledWith(expect.any(String), file.host, file.uri, file.name, 1);
    expect(onProgress.mock.calls).toEqual([[0.5]]);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('stops a transfer when asked, and never starts one that was stopped before', async () => {
    const stop = new AbortController();
    upload.mockImplementation(async (id: string) => {
      stop.abort();
      expect(cancel).toHaveBeenCalledWith(id);
      throw Object.assign(new Error('closed'), { code: 'ERR_READER_CANCELED' });
    });
    await expect(sendToReader({ ...file, signal: stop.signal })).rejects.toMatchObject({
      kind: 'canceled',
    });
    upload.mockClear();
    await expect(sendToReader({ ...file, signal: stop.signal })).rejects.toMatchObject({
      kind: 'canceled',
    });
    expect(upload).not.toHaveBeenCalled();
  });

  it.each([
    ['ERR_READER_UNREACHABLE', 'unreachable'],
    ['ERR_READER_REFUSED', 'refused'],
    ['ERR_READER_NO_ANSWER', 'no-answer'],
    ['ERR_READER_ADDRESS', 'address'],
    ['ERR_READER_FILE', 'file'],
    ['ERR_SOMETHING_ELSE', 'no-answer'],
  ])('%s means %s, and the message keeps the address and the book out', async (code, kind) => {
    upload.mockRejectedValue(Object.assign(new Error(`${file.host} ${file.name}`), { code }));
    const error: unknown = await sendToReader(file).catch((e: unknown) => e);
    expect(error).toMatchObject({ kind, message: `Reader connection: ${kind}` });
  });
});
