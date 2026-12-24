import { Asset } from 'expo-asset';

import { localFile } from './local-file';

jest.mock('expo-asset', () => ({ Asset: { fromModule: jest.fn() } }));

/** Like expo-asset: a downloaded asset is not fetched again. */
function assetWith(localUri: string | null, copied: string) {
  const asset = {
    name: 'skin',
    localUri,
    downloaded: localUri !== null,
    downloadAsync: jest.fn(async () => {
      if (!asset.downloaded) Object.assign(asset, { localUri: copied, downloaded: true });
    }),
  };
  jest.mocked(Asset.fromModule).mockReturnValue(asset as unknown as Asset);
}

it('copies a picture out of the installed app, where it is only a resource name', async () => {
  assetWith('assets_figure_skin', 'file:///cache/skin.jpg');
  expect(await localFile(1)).toEqual({ localUri: 'file:///cache/skin.jpg' });
});

it('uses the file an update already brought', async () => {
  assetWith('file:///updates/skin.jpg', 'file:///never');
  expect(await localFile(1)).toEqual({ localUri: 'file:///updates/skin.jpg' });
});

it('says so when there is no file, so the still picture stays', async () => {
  assetWith(null, 'assets_figure_skin');
  await expect(localFile(1)).rejects.toThrow('No file for the asset skin');
});
