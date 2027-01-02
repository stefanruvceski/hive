import { remote } from './api';
import { keepPiccoBox, knockAtPiccoBox, readPiccoBox, swapPiccoLetters } from './picco-box';
import { lockAsPicco, openAsPicco } from './picco-box-testing';

const mockSecrets = new Map<string, string>();
jest.mock('./secrets', () => ({
  readSecret: async (name: string) => mockSecrets.get(name) ?? null,
  writeSecret: async (name: string, value: string | null) => {
    if (value) mockSecrets.set(name, value);
    else mockSecrets.delete(name);
  },
}));
jest.mock('./api', () => ({ remote: jest.fn() }));
jest.mock('expo-crypto', () =>
  jest.requireActual<typeof import('./picco-box-testing')>('./picco-box-testing').mockAes(),
);

const KEY = `${'A'.repeat(42)}w=`;
const OTHER = `${'B'.repeat(42)}w=`;
const box = { server: 'https://box.example', word: '0123456789abcdef0123456789abcdef', key: KEY };
const answers = (status: number, text = '') =>
  jest.mocked(remote).mockResolvedValueOnce({ status, text });

beforeEach(() => jest.clearAllMocks());

it('keeps the code of the Picco and forgets it', async () => {
  expect(await readPiccoBox()).toBeNull();
  await keepPiccoBox(`hive-picco 1 ${box.server} ${box.word} ${KEY}`);
  expect(await readPiccoBox()).toEqual(box);
  await keepPiccoBox(null);
  expect(await readPiccoBox()).toBeNull();
});

it('leaves a locked letter and opens the one that waits', async () => {
  answers(200, lockAsPicco('1\nW\tČučanj', KEY));
  expect(await swapPiccoLetters(box, '1\nP\tšta')).toBe('1\nW\tČučanj');
  const [url, request] = jest.mocked(remote).mock.calls[0]!;
  expect(url).toBe('https://box.example/api/box?put=plan&get=log');
  expect(request?.headers).toMatchObject({ Authorization: `Bearer ${box.word}` });
  expect(request?.body).not.toContain('P');
  expect(openAsPicco(String(request?.body), KEY)).toBe('1\nP\tšta');
});

it('has no letter when there is none, or one under another key', async () => {
  answers(204);
  expect(await swapPiccoLetters(box, '1')).toBeNull();
  answers(200, lockAsPicco('1', OTHER));
  expect(await swapPiccoLetters(box, '1')).toBeNull();
  answers(200, 'bm90IG91cnM=');
  expect(await swapPiccoLetters(box, '1')).toBeNull();
});

it('says what to do when the server does not let it in, or does not answer', async () => {
  answers(204);
  await expect(knockAtPiccoBox(box)).resolves.toBeUndefined();
  answers(401);
  await expect(knockAtPiccoBox(box)).rejects.toThrow('Scan the code again');
  answers(502);
  await expect(swapPiccoLetters(box, '1')).rejects.toThrow('Try again later');
});
