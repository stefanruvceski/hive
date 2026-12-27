import { newerApk, type Running } from './new-apk';

const [mine, other, older] = ['a', 'b', 'c'].map((letter) => letter.repeat(40)) as [
  string,
  string,
  string,
];
const running: Running = { runtime: mine, createdAt: new Date('2026-12-27T17:20:00Z') };
const address = (runtime: string) =>
  `https://github.com/stefanruvceski/hive/releases/download/preview-${runtime}/hive-preview.apk`;
const release = (runtime: string, at: string, url = address(runtime)) => ({
  tag_name: `preview-${runtime}`,
  published_at: at,
  assets: [{ browser_download_url: url }],
});

it('finds the newest APK of another version', () => {
  const releases = [
    release(older, '2026-12-28T08:00:00Z'),
    release(other, '2026-12-28T10:00:00Z'),
    release(mine, '2026-12-27T17:30:00Z'),
  ];
  expect(newerApk(releases, running)).toBe(address(other));
});

it('offers nothing when the newest one is what runs here', () => {
  const releases = [release(mine, '2026-12-28T10:00:00Z'), release(older, '2026-12-28T08:00:00Z')];
  expect(newerApk(releases, running)).toBeNull();
});

it('never offers an older version to an APK built after it', () => {
  expect(newerApk([release(other, '2026-12-27T12:00:00Z')], running)).toBeNull();
});

it('takes an APK only from Hive’s own releases', () => {
  const at = '2026-12-28T10:00:00Z';
  const elsewhere = [
    release(other, at, 'https://example.com/hive-preview.apk'),
    release(other, at, address(other).replace('https:', 'http:')),
    release(other, at, address(other).replace('stefanruvceski/hive', 'stefanruvceski/hive-evil')),
    release(other, at, address(other).replace('.apk', '.zip')),
    { ...release(other, at), tag_name: 'v2.0.0' },
    { ...release(other, at), published_at: null },
  ];
  for (const one of elsewhere) expect(newerApk([one], running)).toBeNull();
});

it('reads no answer it does not know as nothing new', () => {
  expect(newerApk([], running)).toBeNull();
  expect(newerApk({ message: 'Not Found' }, running)).toBeNull();
});
