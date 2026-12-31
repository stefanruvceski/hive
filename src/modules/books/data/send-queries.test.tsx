import { File } from 'expo-file-system';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { testFiles } from '@/lib/db/testing/fake-expo-file-system';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';
import { ReaderConnectionError, sendToReader } from '@/lib/local-reader';
import { uploadFile } from '@/lib/transfer';

import {
  useBooxAccount,
  useConnectBoox,
  useDevices,
  useDisconnectBoox,
  useOpub,
  useSendPage,
  useSetOpub,
} from './account-queries';
import { booksTodos } from './schema';
import {
  useFollowCloud,
  useLastReader,
  useSendOverWifi,
  useSendThroughCloud,
} from './send-queries';
import { putOnShelf, useSends, useShelf } from './shelf-queries';
import { boox } from './testing/fake-boox';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('expo-image-manipulator', () => jest.requireActual('./testing/fake-images'));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => undefined),
  deactivateKeepAwake: jest.fn(async () => undefined),
}));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA1: 'SHA-1' },
  digest: async () => new Uint8Array(20).buffer,
  randomUUID: () => 'cbd6465a-965e-488f-b5b3-4d8954466d84',
}));
jest.mock('@/lib/local-reader', () => ({
  ...jest.requireActual('@/lib/local-reader'),
  sendToReader: jest.fn(),
}));
jest.mock('@/lib/transfer', () => ({ uploadFile: jest.fn() }));
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api'),
  remote: jest.requireActual('./testing/fake-boox').answerAsBoox,
}));
const mockSecrets = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (name: string) => mockSecrets.get(name) ?? null,
  setItemAsync: async (name: string, value: string) => void mockSecrets.set(name, value),
  deleteItemAsync: async (name: string) => void mockSecrets.delete(name),
}));

beforeEach(async () => {
  jest.mocked(sendToReader).mockReset();
  jest.mocked(uploadFile).mockReset();
  boox.reset();
  mockSecrets.clear();
  testFiles.clear();
  await openTestDatabase();
});

async function book() {
  testFiles.set('/downloads/Seobe.epub', 'PK');
  testFiles.set('/downloads/Seobe.txt', 'Bio jednom');
  const { id } = await putOnShelf(new File('/downloads/Seobe.txt'));
  const item = (await readQuery(useShelf)).find((one) => one.id === id);
  if (!item) throw new Error('no item');
  return item;
}
const going = () => ({ signal: new AbortController().signal, onProgress: jest.fn() });
const results = async (id: string) =>
  (await readQuery(() => useSends(id))).map(({ way, result }) => [way, result]);
const connect = (code = '123456') =>
  runMutation(useConnectBoox, { email: ' me@example.com ', code });

describe('over Wi-Fi', () => {
  it('sends the book and notes that the reader has it', async () => {
    const item = await book();
    await runMutation(useSendOverWifi, { item, host: '192.168.1.30', ...going() });
    expect(jest.mocked(sendToReader).mock.calls[0]?.[0]).toMatchObject({
      host: '192.168.1.30',
      name: 'Seobe.epub',
      type: 'book',
    });
    expect(await results(item.id)).toEqual([['wifi', 'sent']]);
  });

  it('remembers the reader that took a book, and no other', async () => {
    const item = await book();
    const send = (host: string) => runMutation(useSendOverWifi, { item, host, ...going() });
    jest.mocked(sendToReader).mockRejectedValueOnce(new ReaderConnectionError('unreachable'));
    await expect(send('192.168.1.99')).rejects.toMatchObject({ kind: 'unreachable' });
    expect(await readQuery(useLastReader)).toBeNull();
    await runMutation(useSetOpub, false);
    await send('192.168.1.30');
    expect(await readQuery(useLastReader)).toBe('192.168.1.30');
    expect(await readQuery(useOpub)).toBe(false);
  });

  it.each([
    ['no-answer', [['wifi', 'unsure']]],
    ['unreachable', []],
    ['refused', []],
    ['canceled', []],
  ] as const)('after %s notes %j and does not try again', async (kind, noted) => {
    const item = await book();
    jest.mocked(sendToReader).mockRejectedValue(new ReaderConnectionError(kind));
    const send = runMutation(useSendOverWifi, { item, host: '192.168.1.30', ...going() });
    await expect(send).rejects.toMatchObject({ kind });
    expect(sendToReader).toHaveBeenCalledTimes(1);
    expect(await results(item.id)).toEqual(noted);
  });
});

it('notes a send that was stopped after all of it had gone out', async () => {
  const item = await book();
  jest.mocked(sendToReader).mockImplementation(async ({ onProgress }) => {
    onProgress?.(1);
    throw new ReaderConnectionError('canceled');
  });
  const send = runMutation(useSendOverWifi, { item, host: '192.168.1.30', ...going() });
  await expect(send).rejects.toMatchObject({ kind: 'canceled' });
  expect(await results(item.id)).toEqual([['wifi', 'unsure']]);
});

describe('through the cloud', () => {
  it('uploads the book, tells the reader, and sees when it was fetched', async () => {
    const item = await book();
    await connect();
    await runMutation(useSendThroughCloud, { item, ...going() });

    const [url, , options] = jest.mocked(uploadFile).mock.calls[0] ?? [];
    const key = 'u42/push/nano/cbd6465a-965e-488f-b5b3-4d8954466d84.epub';
    expect(url).toBe(`https://onyx-cloud-us.oss-us-west-1.aliyuncs.com/${key}`);
    expect(options?.headers['x-oss-security-token']).toBe('sts');
    expect(boox.pushes).toMatchObject([
      { resourceKey: key, resourceType: 'epub', name: 'Seobe.epub', convertToOpub: true },
    ]);
    expect(await results(item.id)).toEqual([['cloud', 'waiting']]);

    expect(await readQuery(() => useFollowCloud(item.id, true))).toBe(false);
    boox.taken.add('push1');
    expect(await readQuery(() => useFollowCloud(item.id, true))).toBe(true);
    expect(await results(item.id)).toEqual([['cloud', 'taken']]);
  });

  it('does as the user wants about BOOX’s own format', async () => {
    const item = await book();
    await connect();
    expect(await readQuery(useOpub)).toBe(true);
    await runMutation(useSetOpub, false);
    await runMutation(useSendThroughCloud, { item, ...going() });
    expect(boox.pushes[0]).toMatchObject({ convertToOpub: false });
  });

  it('says to look at the reader when only the last answer was lost', async () => {
    const item = await book();
    await connect();
    jest.mocked(uploadFile).mockImplementation(async () => void (boox.offline = true));
    const send = runMutation(useSendThroughCloud, { item, ...going() });
    await expect(send).rejects.toMatchObject({ problem: 'unsure' });
    expect(await results(item.id)).toEqual([['cloud', 'unsure']]);
  });

  it('notes nothing when the upload fails, and gives no detail away', async () => {
    const item = await book();
    await connect();
    jest.mocked(uploadFile).mockRejectedValue(new TypeError('https://bucket/secret-path failed'));
    const send = runMutation(useSendThroughCloud, { item, ...going() });
    await expect(send).rejects.toMatchObject({ problem: 'offline', message: 'BOOX: offline' });
    expect(boox.pushes).toEqual([]);
    expect(await results(item.id)).toEqual([]);
  });
});

describe('the BOOX account', () => {
  it('is connected with a code; the token stays in the Keystore', async () => {
    await expect(connect('000000')).rejects.toMatchObject({ problem: 'code' });
    expect(await readQuery(useBooxAccount)).toBeNull();

    await connect();
    expect(await readQuery(useBooxAccount)).toBe('me@example.com');
    expect([...mockSecrets.keys()]).toEqual(['books.boox']);
    expect(await readQuery(() => useDevices(true))).toEqual([{ id: 'd1', name: 'My Picco' }]);

    await runMutation(useDisconnectBoox, undefined);
    expect(mockSecrets.size).toBe(0);
  });

  it('is asked for again when the token no longer works', async () => {
    await connect();
    boox.tokenWorks = false;
    await expect(runMutation(useSendPage, 'https://example.com/a')).rejects.toMatchObject({
      problem: 'sign-in',
    });
    expect(await readQuery(useBooxAccount)).toBeNull();
  });

  it('stays when a late answer turns down the token before it', async () => {
    await connect();
    boox.meanwhile = () => {
      boox.tokenWorks = false;
      mockSecrets.set('books.boox', JSON.stringify({ token: 'new', uid: 'u42', email: 'me' }));
    };
    await expect(runMutation(useSendPage, 'https://example.com/a')).rejects.toMatchObject({
      problem: 'sign-in',
    });
    expect(await readQuery(useBooxAccount)).toBe('me');
  });

  it('survives a damaged entry in the Keystore', async () => {
    mockSecrets.set('books.boox', '{"token":');
    expect(await readQuery(useBooxAccount)).toBeNull();
    mockSecrets.set('books.boox', '{"token":"t","uid":"../x"}');
    expect(await readQuery(useBooxAccount)).toBeNull();
  });

  it('sends a web page to the reader, and touches nothing else', async () => {
    await connect();
    await runMutation(useSendPage, 'https://example.com/article');
    expect(boox.pushes).toEqual([{ url: 'https://example.com/article' }]);
    expect(getDb().select().from(booksTodos).all()).toEqual([]);
  });
});
