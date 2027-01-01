// The bomb game: its manual as a book for the reader, and the number the table plays by, which is
// remembered until Hive is closed. The game itself keeps nothing.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { File } from 'expo-file-system';

import { writeEpubFile } from '@/lib/epub-file';
import { breathe, type Making } from '@/utils/breathe';
import { encodeGreyPng } from '@/utils/grey-png';
import { newId } from '@/utils/ids';

import { booksKeys } from './keys';
import { trickFolder } from './photo';
import { putOnShelf } from './shelf-queries';
import { manualOf, sheetsOf } from '../domain/bomb-manual';
import { drawBombPage } from '../domain/bomb-pages';

let remembered: number | null = null;

/** The number of the manual on the table: the one made or played by last, null when there was none. */
export const rememberedManual = (): number | null => remembered;

export function rememberManual(number: number | null): void {
  remembered = number;
}

/** On the shelf and on the reader; the pages are in Serbian. */
export const bombTitle = (number: number) => `Bomba: priručnik ${number}`;

type MakeManual = Making & { number: number };

/** Draws the manual with this number, puts it on the shelf and gives its id there. */
export function useMakeBombManual() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ number, signal, onProgress }: MakeManual): Promise<string> => {
      const sheets = sheetsOf(manualOf(number));
      const about = {
        id: `urn:hive:${newId()}`,
        title: bombTitle(number),
        author: '',
        language: 'sr',
      };
      const into = new File(trickFolder(), 'bomb.epub');
      try {
        const file = await writeEpubFile(into, about, async (writer) => {
          const names: string[] = [];
          for (const sheet of sheets) {
            const { width, height, grey } = drawBombPage(sheet);
            names.push(
              writer.addPicture(encodeGreyPng(width, height, grey, 1), 'png', names.length === 0),
            );
            onProgress(names.length / sheets.length);
            await breathe(signal);
          }
          writer.addFrames(names);
        });
        const { id } = await putOnShelf(file);
        rememberManual(number);
        return id;
      } finally {
        if (into.exists) into.delete();
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.items() }),
  });
}
