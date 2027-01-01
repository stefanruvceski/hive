// The ghost photo: takes a picture, draws its pages, and makes the book that goes to the reader.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';
import {
  CameraType,
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
} from 'expo-image-picker';
import { Platform } from 'react-native';

import { writeEpubFile } from '@/lib/epub-file';
import { breathe } from '@/utils/breathe';
import { escapeXml } from '@/utils/escape-xml';
import { encodeGreyPng } from '@/utils/grey-png';

import { booksKeys } from './keys';
import { middleOf } from './pixels';
import { putOnShelf } from './shelf-queries';
import { GHOST, ghostPages } from '../domain/ghost';
import { BookError } from '../domain/problems';

/**
 * Whether a photo can be taken right here. Not on iOS: what the app says there about the camera is only
 * about cards and receipts, and that text changes with a store release alone.
 */
export const canTakePhoto = Platform.OS === 'android';

const folder = () => new Directory(Paths.cache, 'books-ghost');

/** The photo of this person goes with the trick: nothing of it stays in the cache. */
export function forgetGhost(): void {
  const pages = folder();
  if (pages.exists) pages.delete();
}

async function photoFrom(source: 'camera' | 'library'): Promise<string | null> {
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

/** Takes or picks a photo and draws the pages; null when the user took none. Gives their addresses. */
export const useDrawGhost = () =>
  useMutation({
    mutationFn: async (source: 'camera' | 'library'): Promise<string[] | null> => {
      const photo = await photoFrom(source);
      if (photo === null) return null;
      try {
        const picture = await middleOf(photo, GHOST, () => breathe());
        forgetGhost();
        folder().create({ intermediates: true, idempotent: true });
        const pages: string[] = [];
        // Another fog every time, also for the same photo.
        const now = Date.now();
        for (const { width, height, grey } of ghostPages(picture, now)) {
          const file = new File(folder(), `${now}-${pages.length}.png`);
          file.create();
          await file.write(encodeGreyPng(width, height, grey));
          pages.push(file.uri);
          await breathe();
        }
        return pages;
      } finally {
        // The picker and the camera leave their copy in Hive's cache. Anything else is not Hive's.
        const copy = photo.startsWith('file:') ? new File(photo) : null;
        if (copy?.exists) copy.delete();
      }
    },
  });

/** Says nothing about what is in it, and its cover is only fog. */
const TITLE = 'Fog';

/** Makes the book, puts it on the shelf and gives its id there. */
export function useSaveGhost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ pages, message }: { pages: readonly string[]; message: string }) => {
      const about = {
        id: `urn:hive:ghost:${new File(pages[0] ?? '').name}`,
        title: TITLE,
        author: '',
      };
      const file = await writeEpubFile(new File(folder(), 'fog.epub'), about, async (writer) => {
        const names: string[] = [];
        for (const uri of pages) {
          const bytes = await new File(uri).bytes();
          names.push(writer.addPicture(bytes, 'png', names.length === 0));
        }
        writer.addFrames(names);
        const text = message.trim();
        if (text) writer.addChapter({ title: null, body: `<h1>${escapeXml(text)}</h1>` });
      });
      const { id } = await putOnShelf(file);
      forgetGhost();
      return id;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.items() }),
  });
}
