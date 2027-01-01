// The photo booth: a page to look at, and the book of them that goes to the reader.
import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { File } from 'expo-file-system';

import { writeEpubFile } from '@/lib/epub-file';
import { breathe, type Making } from '@/utils/breathe';
import { encodeGreyPng } from '@/utils/grey-png';
import { newId } from '@/utils/ids';

import { booksKeys } from './keys';
import { trickFolder } from './photo';
import { putOnShelf } from './shelf-queries';
import { boothBook, type BoothPage, drawBoothPage, samplePage } from '../domain/booth';

/** What the pages to look at are called, among the other things on their way to the shelf. */
const SAMPLE = 'booth-';

const png = (page: BoothPage) => {
  const { width, height, grey } = drawBoothPage(page);
  return encodeGreyPng(width, height, grey, 1);
};

/** The pages that were looked at go when the screen is left. */
export function forgetBooth(): void {
  const folder = trickFolder();
  if (!folder.exists) return;
  for (const file of folder.list()) {
    if (file instanceof File && file.name.startsWith(SAMPLE)) file.delete();
  }
}

const pageQuery = (turn: number) =>
  queryOptions({
    queryKey: booksKeys.boothPage(turn),
    queryFn: async () => {
      trickFolder().create({ intermediates: true, idempotent: true });
      // A new name each time: a picture is remembered by its address.
      const file = new File(trickFolder(), `${SAMPLE}${Date.now()}-${turn}.png`);
      file.create();
      await file.write(png(samplePage(turn, Math.random)));
      return file.uri;
    },
    // The file is gone with the screen, so its address is worth nothing later.
    gcTime: 0,
    staleTime: Infinity,
    networkMode: 'always',
  });

/** The address of a page as the reader will show it: the cover first, then another shot every turn. */
export const useBoothPage = (turn: number) =>
  useQuery({ ...pageQuery(turn), placeholderData: keepPreviousData });

/** On the shelf and on the reader; the pages are in Serbian. */
const TITLE = 'Foto kabina';

type MakeBooth = Making & { rounds: number };

/** Draws the prompts by lot, makes the book, puts it on the shelf and gives its id there. */
export function useMakeBooth() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ rounds, signal, onProgress }: MakeBooth): Promise<string> => {
      const pages = boothBook(rounds, Math.random);
      const about = { id: `urn:hive:${newId()}`, title: TITLE, author: '', language: 'sr' };
      const into = new File(trickFolder(), 'booth.epub');
      try {
        const file = await writeEpubFile(into, about, async (writer) => {
          const names: string[] = [];
          for (const page of pages) {
            names.push(writer.addPicture(png(page), 'png', names.length === 0));
            onProgress(names.length / pages.length);
            await breathe(signal);
          }
          writer.addFrames(names);
        });
        return (await putOnShelf(file)).id;
      } finally {
        if (into.exists) into.delete();
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.items() }),
  });
}
