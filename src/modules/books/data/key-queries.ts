// Ključ: the photos it is played with, kept between games, and the book of keys for the reader.
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

import { writeEpubFile } from '@/lib/epub-file';
import { keptFolder } from '@/lib/kept-files';
import { breathe, type Making } from '@/utils/breathe';
import { encodeGreyPng } from '@/utils/grey-png';
import { newId } from '@/utils/ids';

import { booksKeys } from './keys';
import { trickFolder } from './photo';
import { putOnShelf } from './shelf-queries';
import { drawKeyPage, keyBook } from '../domain/key-pages';

/**
 * A folder beside the shelf's, not in it: the shelf sweeps files it has no row for. Like the shelf it is
 * not in a backup, and "Delete all data" takes it.
 */
const folder = () => keptFolder('books-key');
const END = '.jpg';

/** Enough for a quarter of a phone's width, at a few dozen KB a photo. */
const LONGEST = 600;
const QUALITY = 0.8;
/** More photos than anyone plays through; past it the pool only costs room. */
export const POOL_MOST = 200;

const poolQuery = () =>
  queryOptions({
    queryKey: booksKeys.keyPool(),
    queryFn: async (): Promise<string[]> =>
      folder()
        .list()
        .filter((entry): entry is File => entry instanceof File && entry.name.endsWith(END))
        .map(({ uri }) => uri)
        .sort(),
    networkMode: 'always',
  });

/** Where the photos of the pool are. They never leave the phone. */
export const useKeyPool = () => useQuery(poolQuery());

/** A small, upright copy in the pool. The photo itself is left as it is. */
async function keep(uri: string): Promise<void> {
  // Made smaller while it is read: a whole photo would not fit in the memory many times over.
  const image = await ImageManipulator.manipulate(uri, {
    maxWidth: LONGEST,
    maxHeight: LONGEST,
  }).renderAsync();
  const saved = await image
    .saveAsync({ format: SaveFormat.JPEG, compress: QUALITY })
    // The pixels would otherwise stay until JavaScript collects its garbage.
    .finally(() => image.release());
  await new File(saved.uri).move(new File(folder(), `${newId()}${END}`));
}

export type AddedPhotos = {
  added: number;
  /** How many could not be opened. */
  leftOut: number;
};

/**
 * Lets the user pick up to `room` photos in the phone's own picker, which needs no permission, and keeps
 * a small copy of each. Null when they picked none.
 */
export function useAddKeyPhotos() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (room: number): Promise<AddedPhotos | null> => {
      const picked = await launchImageLibraryAsync({
        mediaTypes: 'images',
        allowsMultipleSelection: true,
        selectionLimit: room,
      });
      if (picked.canceled) return null;
      const uris = picked.assets.map(({ uri }) => uri);
      let added = 0;
      try {
        // One after another: each holds a whole picture in the memory.
        for (const uri of uris.slice(0, room)) {
          try {
            await keep(uri);
            added += 1;
          } catch {
            // Counted in `leftOut`: the others are still good.
          }
        }
      } finally {
        // The picker hands over whole files in Hive's cache. Anything else is not Hive's to delete.
        for (const uri of uris) {
          const copy = uri.startsWith('file:') ? new File(uri) : null;
          if (copy?.exists) copy.delete();
        }
      }
      return { added, leftOut: uris.length - added };
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.keyPool() }),
  });
}

/** Forgets every photo of the pool. */
export function useClearKeyPool() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<void> => {
      folder().delete();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.keyPool() }),
  });
}

/** On the shelf and on the reader; the pages are in Serbian. */
const TITLE = 'Ključ';

/**
 * Makes the book of keys, puts it on the shelf and gives its id there. It is the same book every time:
 * one is enough for every game.
 */
export function useMakeKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ signal, onProgress }: Making): Promise<string> => {
      const chapters = keyBook();
      const all = chapters.reduce((sum, { pages }) => sum + pages.length, 0);
      const about = { id: `urn:hive:${newId()}`, title: TITLE, author: '', language: 'sr' };
      const into = new File(trickFolder(), 'key.epub');
      try {
        let done = 0;
        const file = await writeEpubFile(into, about, async (writer) => {
          for (const { title, pages } of chapters) {
            const names: string[] = [];
            for (const page of pages) {
              const { width, height, grey } = drawKeyPage(page);
              // Packed fast, not tightly: the wait is felt, the size of flat shapes is not.
              names.push(
                writer.addPicture(encodeGreyPng(width, height, grey, 1), 'png', done === 0),
              );
              onProgress((done += 1) / all);
              await breathe(signal);
            }
            writer.addFrames(names, title);
          }
        });
        return (await putOnShelf(file)).id;
      } finally {
        if (into.exists) into.delete();
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.items() }),
  });
}
