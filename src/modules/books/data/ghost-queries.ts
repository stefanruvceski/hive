// The ghost photo: takes a picture, draws its pages, and makes the book that goes to the reader.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';

import { writeEpubFile } from '@/lib/epub-file';
import { breathe } from '@/utils/breathe';
import { escapeXml } from '@/utils/escape-xml';
import { encodeGreyPng } from '@/utils/grey-png';
import { newId } from '@/utils/ids';

import { booksKeys } from './keys';
import { forgetPhoto, photoFrom, type PhotoSource, trickFolder } from './photo';
import { middleOf } from './pixels';
import { putOnShelf } from './shelf-queries';
import { GHOST, ghostPages, type Grey } from '../domain/ghost';

export { canTakePhoto } from './photo';

/** The photo of this person goes with the trick: nothing of it stays in the cache. */
export function forgetGhost(): void {
  const pages = trickFolder();
  if (pages.exists) pages.delete();
}

/** Longer than anyone plays with one photo. */
const LEFT_BEHIND_MS = 60 * 60_000;

/** What stayed behind when Hive was closed halfway: pages, and the copies the picker and the camera make. */
export function tidyGhost(now = Date.now()): void {
  for (const left of [trickFolder(), new Directory(Paths.cache, 'ImagePicker')]) {
    if (!left.exists) continue;
    for (const file of left.list()) {
      const isOld = file instanceof File && now - (file.modificationTime ?? 0) > LEFT_BEHIND_MS;
      if (isOld) file.delete();
    }
  }
}

type DrawGhost = { source: PhotoSource; signal: AbortSignal };

/** Takes or picks a photo and draws the pages; null when the user took none. Gives their addresses. */
export const useDrawGhost = () =>
  useMutation({
    mutationFn: async ({ source, signal }: DrawGhost): Promise<string[] | null> => {
      const photo = await photoFrom(source);
      if (photo === null) return null;
      try {
        const picture = await middleOf(photo, GHOST, () => breathe(signal));
        return await drawPages(picture, signal);
      } catch (error) {
        // Left before it was ready: what is there already goes too.
        forgetGhost();
        throw error;
      } finally {
        forgetPhoto(photo);
      }
    },
  });

async function drawPages(picture: Grey, signal: AbortSignal): Promise<string[]> {
  forgetGhost();
  trickFolder().create({ intermediates: true, idempotent: true });
  const pages: string[] = [];
  // Another fog every time, also for the same photo.
  const now = Date.now();
  for (const page of ghostPages(picture, now)) {
    await breathe(signal);
    if (!page) continue;
    const file = new File(trickFolder(), `${now}-${pages.length}.png`);
    file.create();
    await file.write(encodeGreyPng(page.width, page.height, page.grey, 1));
    pages.push(file.uri);
    await breathe(signal);
  }
  return pages;
}

/** Says nothing about what is in it, and its cover is only fog. */
const TITLE = 'Fog';

/** Makes the book, puts it on the shelf and gives its id there. */
export function useSaveGhost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ pages, message }: { pages: readonly string[]; message: string }) => {
      const about = {
        // Some readers show it, so it does not say what this is either.
        id: `urn:hive:${newId()}`,
        title: TITLE,
        author: '',
      };
      const file = await writeEpubFile(
        new File(trickFolder(), 'fog.epub'),
        about,
        async (writer) => {
          const names: string[] = [];
          for (const uri of pages) {
            const bytes = await new File(uri).bytes();
            names.push(writer.addPicture(bytes, 'png', names.length === 0));
          }
          writer.addFrames(names);
          const text = message.trim();
          if (text) writer.addChapter({ title: null, body: `<h1>${escapeXml(text)}</h1>` });
        },
      );
      const { id } = await putOnShelf(file);
      forgetGhost();
      return id;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.items() }),
  });
}
