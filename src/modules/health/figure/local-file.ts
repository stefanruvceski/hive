import { Asset } from 'expo-asset';

/**
 * A bundled picture as a file on the phone, which is all Expo GL can read. In an installed Android
 * app the picture is a resource inside the APK: expo-asset then gives only its name and calls it
 * downloaded, and Expo GL would draw nothing without a word. Asking again copies it out.
 */
export async function localFile(source: number): Promise<{ localUri: string }> {
  const asset = Asset.fromModule(source);
  if (!asset.localUri?.startsWith('file://')) asset.downloaded = false;
  await asset.downloadAsync();
  const { localUri } = asset;
  if (!localUri?.startsWith('file://')) throw new Error(`No file for the asset ${asset.name}`);
  return { localUri };
}
