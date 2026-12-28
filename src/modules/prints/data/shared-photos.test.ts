import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing';

import { routeOfShare, sharedPhotos } from './shared-photos';

jest.mock('expo-sharing', () => ({ clearSharedPayloads: jest.fn(), getSharedPayloads: jest.fn() }));

const shares = (...payloads: { value: string; shareType: string }[]) =>
  jest.mocked(getSharedPayloads).mockReturnValueOnce(payloads as never);
const image = (value: string) => ({ value, shareType: 'image' });

const link = (path: string, initial = false) => routeOfShare({ path, initial });
const photosAt = (route: string | null) => sharedPhotos(route?.split('/').at(-1) ?? '');

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getSharedPayloads).mockReturnValue([]);
});

it('gives every share a screen of its own, which finds its photos in their order', () => {
  shares(image('content://media/2'), image('content://media/1'));
  const first = link('hive://expo-sharing');
  expect(first).toMatch(/^\/prints\/shared\/[\w-]+$/);
  expect(photosAt(first)).toEqual(['content://media/2', 'content://media/1']);
  // Otherwise the same photos would come again when Hive's JavaScript starts again.
  expect(clearSharedPayloads).toHaveBeenCalledTimes(1);

  shares(image('content://media/3'));
  const second = link('hive-preview://expo-sharing?x=1');
  expect(second).not.toBe(first);
  expect(photosAt(second)).toEqual(['content://media/3']);
});

it('takes photos only, and only ones that another app lets it read', () => {
  shares(
    { value: 'Look at this', shareType: 'text' },
    { value: 'content://media/9', shareType: 'video' },
    image('file:///data/user/0/com.ruvceski.hive/files/SQLite/hive.db'),
    image('https://example.com/a.jpg'),
    image('content://media/1'),
  );

  expect(photosAt(link('hive://expo-sharing'))).toEqual(['content://media/1']);
});

it('finds the photos when Android had closed Hive, although no link tells of them', () => {
  shares(image('content://media/1'));

  expect(photosAt(link('hive:///', true))).toEqual(['content://media/1']);
});

it('leaves every other link as it is', () => {
  expect(link('hive://habits/month', true)).toBe('hive://habits/month');
  expect(link('hive://habits/expo-sharing')).toBe('hive://habits/expo-sharing');
  expect(link('hive://expo-sharing-other')).toBe('hive://expo-sharing-other');
  expect(getSharedPayloads).toHaveBeenCalledTimes(1);
});

it('stays where it is when nothing usable was shared, or starts at Home', () => {
  shares(image('https://example.com/a.jpg'));
  expect(link('hive://expo-sharing')).toBeNull();
  expect(link('hive://expo-sharing', true)).toBe('/');

  jest.mocked(getSharedPayloads).mockImplementation(() => {
    throw new Error('not allowed to read it');
  });
  expect(link('hive://expo-sharing')).toBeNull();
  expect(link('hive:///', true)).toBe('hive:///');
});

it('knows nothing of a share from before Hive was started, or a made-up one', () => {
  expect(sharedPhotos('made-up')).toBeNull();
});
