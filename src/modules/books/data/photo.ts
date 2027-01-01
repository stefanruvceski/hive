// Photos of people for the tricks on the reader: taken or picked, and gone afterwards.
import { Directory, File, Paths } from 'expo-file-system';
import {
  CameraType,
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
} from 'expo-image-picker';
import { Platform } from 'react-native';

import { BookError } from '../domain/problems';

/** Pages and books that are on their way to the shelf; swept when Hive was closed halfway. */
export const trickFolder = () => new Directory(Paths.cache, 'books-ghost');

export type PhotoSource = 'camera' | 'library';

/**
 * Whether a photo can be taken right here. Not on iOS: what the app says there about the camera is only
 * about cards and receipts, and that text changes with a store release alone. Not before Android 10: there
 * the camera needs a permission to write files, which Hive does not ask for.
 */
export const canTakePhoto = Platform.OS === 'android' && Number(Platform.Version) >= 29;

/** The address of a photo, or null when the user took none. */
export async function photoFrom(source: PhotoSource): Promise<string | null> {
  if (source === 'camera') {
    const { granted } = await requestCameraPermissionsAsync();
    if (!granted) throw new BookError('no-camera');
  }
  const taken =
    source === 'camera'
      ? await launchCameraAsync({ mediaTypes: 'images', cameraType: CameraType.back })
      : await launchImageLibraryAsync({ mediaTypes: 'images' });
  return taken.canceled ? null : (taken.assets[0]?.uri ?? null);
}

/** The picker and the camera leave their copy in Hive's cache. Anything else is not Hive's. */
export function forgetPhoto(uri: string): void {
  const copy = uri.startsWith('file:') ? new File(uri) : null;
  if (copy?.exists) copy.delete();
}
