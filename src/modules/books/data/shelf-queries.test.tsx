import { File } from 'expo-file-system';
import { getSharedPayloads } from 'expo-sharing';

import { openTestDatabase } from '@/lib/db/testing';
import { testFiles } from '@/lib/db/testing/fake-expo-file-system';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import { useBooksHomeSummary } from './home-summary';
import { booksSearchRows } from './search-rows';
import { receiveSharedBooks, sharedFiles } from './shared-files';
import {
  tidyBooks,
  useAddFiles,
  useAddShared,
  useBookItem,
  useDeleteItem,
  useSaveDetails,
  useSetState,
  useShelf,
} from './shelf-queries';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('expo-image-manipulator', () => jest.requireActual('./testing/fake-images'));
jest.mock('expo-sharing', () => ({ getSharedPayloads: jest.fn(), clearSharedPayloads: jest.fn() }));

const pick = jest.fn();
Object.assign(File, { pickFileAsync: pick });

beforeEach(async () => {
  jest.clearAllMocks();
  testFiles.clear();
  await openTestDatabase();
});

function outside(path: string, content: string) {
  testFiles.set(path, content);
  return new File(path);
}
const picking = (...result: File[]) => pick.mockResolvedValueOnce({ canceled: false, result });
const shelf = () => readQuery(useShelf);
const useHome = () => {
  const result = useBooksHomeSummary();
  return { data: result, isSuccess: result.status === 'success' };
};
const summary = async () => {
  const result = await readQuery(useHome);
  return result.status === 'success' ? result.summary : null;
};

it('puts picked files on the shelf, each once, and says what it could not take', async () => {
  picking(
    outside('/d/Seobe.txt', 'Bio jednom'),
    outside('/d/copy.txt', 'Bio jednom'),
    outside('/d/a.pdf', '%PDF-1.7'),
  );
  const result = await runMutation(useAddFiles, undefined);

  const [item] = await shelf();
  expect(result).toEqual({
    added: [{ id: item?.id, title: 'Seobe' }],
    already: [item?.id],
    refused: [{ name: 'a.pdf', problem: 'unknown' }],
  });
  expect(item).toMatchObject({ title: 'Seobe', state: 'to-read', hasFile: true, coverUri: null });
  pick.mockResolvedValueOnce({ canceled: true, result: null });
  await expect(runMutation(useAddFiles, undefined)).resolves.toBeNull();
});

it('follows a book from waiting to finished, on Home too, and finds it in Search', async () => {
  expect(await summary()).toMatchObject({ headline: 'Nothing to read' });
  picking(outside('/d/seobe.txt', 'Bio jednom'));
  await runMutation(useAddFiles, undefined);
  const id = (await shelf())[0]?.id ?? '';
  expect(await summary()).toMatchObject({ headline: '1' });

  await runMutation(useSaveDetails, { id, title: ' Seobe ', author: ' Miloš Crnjanski ' });
  await runMutation(useSetState, { id, state: 'reading' as const });
  expect(await summary()).toMatchObject({ headline: 'Seobe', body: 'Miloš Crnjanski' });
  await runMutation(useSetState, { id, state: 'finished' as const });
  expect(await readQuery(() => useBookItem(id))).toMatchObject({
    state: 'finished',
    finishedAt: expect.stringMatching(/^\d{4}-/),
  });
  expect(booksSearchRows()).toMatchObject([
    { id, detail: 'Miloš Crnjanski', text: 'seobe\nmilos crnjanski' },
  ]);
  await expect(runMutation(useSaveDetails, { id, title: ' ', author: '' })).rejects.toThrow(
    'title',
  );
});

it('deletes a book with its file, and sweeps files that lost their book', async () => {
  picking(outside('/d/a.txt', 'a'), outside('/d/b.txt', 'b'));
  await runMutation(useAddFiles, undefined);
  const [first, second] = await shelf();
  await runMutation(useDeleteItem, first?.id ?? '');
  testFiles.set('/data/document/kept/books/stray.epub', 'x');
  tidyBooks();

  const kept = [...testFiles.keys()].filter((path) => path.includes('/kept/books/'));
  expect(kept).toEqual([`/data/document/kept/books/${second?.file}`]);
  expect(await readQuery(() => useBookItem(first?.id ?? ''))).toBeNull();
});

it('still lists a book whose file did not come with a backup', async () => {
  picking(outside('/d/a.txt', 'a'));
  await runMutation(useAddFiles, undefined);
  testFiles.clear();
  expect(await shelf()).toMatchObject([{ title: 'a', hasFile: false }]);
});

describe('files shared by another app', () => {
  const shares = (...payloads: { value: string; shareType: string }[]) =>
    jest.mocked(getSharedPayloads).mockReturnValueOnce(payloads as never);

  it('are put on the shelf once', async () => {
    testFiles.set('content://downloads/1', 'Bio jednom');
    shares({ value: 'content://downloads/1', shareType: 'file' });
    const share = receiveSharedBooks() ?? '';
    expect(sharedFiles(share)).toEqual(['content://downloads/1']);
    expect(sharedFiles('another')).toBeNull();
    await expect(runMutation(useAddShared, 'another')).resolves.toBeNull();
  });

  it('keep the pictures that came with them', () => {
    shares(
      { value: 'content://downloads/1', shareType: 'file' },
      { value: 'content://media/1', shareType: 'image' },
      { value: 'Look at this', shareType: 'text' },
    );
    const share = receiveSharedBooks() ?? '';
    expect(sharedFiles(share)).toEqual(['content://downloads/1', 'content://media/1']);
  });

  it('leave pictures to Prints, and never point at Hive’s own files', () => {
    shares({ value: 'content://media/1', shareType: 'image' });
    expect(receiveSharedBooks()).toBeNull();
    shares({ value: 'file:///data/user/0/hive/hive.db', shareType: 'file' });
    expect(receiveSharedBooks()).toBeNull();
    jest.mocked(getSharedPayloads).mockImplementationOnce(() => {
      throw new Error('no module');
    });
    expect(receiveSharedBooks()).toBeNull();
  });
});
