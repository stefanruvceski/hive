// The murder mystery: photos of the people at the table, a new case from Claude, and the book.
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { File } from 'expo-file-system';

import { askClaude, hasClaudeKey } from '@/lib/claude';
import { writeEpubFile } from '@/lib/epub-file';
import { breathe } from '@/utils/breathe';
import type { EpubWriter } from '@/utils/epub-write';
import { encodeGreyPng } from '@/utils/grey-png';
import { newId } from '@/utils/ids';

import { booksKeys } from './keys';
import { photoFrom, type PhotoSource, trickFolder } from './photo';
import { middleOf } from './pixels';
import { putOnShelf } from './shelf-queries';
import { GHOST, GHOST_PAGES, ghostPages, type Grey, stretched, toFourGreys } from '../domain/ghost';
import { lineUp, resized } from '../domain/line-up';
import { drawRoles, mysteryBook, type MysteryCase, type MysteryPage } from '../domain/mystery';
import { mysteryInstructions, mysteryPrompt } from '../domain/mystery-question';

/** Takes or picks one photo and gives its address; null when the user took none. */
export const useTakePhoto = () =>
  useMutation({ mutationFn: (source: PhotoSource) => photoFrom(source) });

const claudeQuery = () => queryOptions({ queryKey: booksKeys.claude(), queryFn: hasClaudeKey });

/** Whether Claude can be asked right here; otherwise the question goes through the Claude app. */
export const useHasClaude = () => useQuery(claudeQuery());

/** A new case, exactly as Claude wrote it; the screen reads it. The newest large model writes it. */
export const useAskMystery = () =>
  useMutation({
    mutationFn: (wish: string) => askClaude(mysteryInstructions, mysteryPrompt(wish), ''),
  });

export type Player = { id: string; name: string; photo: string };

type MakeMystery = {
  mystery: MysteryCase;
  players: readonly Player[];
  signal: AbortSignal;
  onProgress: (share: number) => void;
};

/** A face above a few words: half as wide as the page. */
const FACE = { width: GHOST.width / 2, height: GHOST.height / 2 } as const;

const png = (picture: Grey) =>
  encodeGreyPng(picture.width, picture.height, toFourGreys(picture), 1);

/** Draws the roles by lot, makes the book, puts it on the shelf and gives its id there. */
export function useMakeMystery() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ mystery, players, signal, onProgress }: MakeMystery): Promise<string> => {
      const steps = players.length + GHOST_PAGES;
      let done = 0;
      const step = async () => {
        onProgress((done += 1) / steps);
        await breathe(signal);
      };
      const faces: Grey[] = [];
      for (const { photo } of players) {
        const face = await middleOf(photo, GHOST, () => breathe(signal));
        faces.push({ ...face, grey: stretched(face.grey) });
        await step();
      }
      const names = players.map(({ name }) => name.trim());
      const book = mysteryBook(mystery, names, drawRoles(players.length, Math.random));
      const about = {
        id: `urn:hive:${newId()}`,
        title: mystery.title,
        author: '',
        language: 'sr',
      };
      try {
        const into = new File(trickFolder(), 'mystery.epub');
        const file = await writeEpubFile(into, about, async (writer) => {
          writer.addFrames([writer.addPicture(png(lineUp(faces)), 'png', true)]);
          for (const page of book.before) {
            addPage(writer, page, faces);
            if (page.face !== undefined) await breathe(signal);
          }
          const fog: string[] = [];
          const murderer = faces[book.murderer];
          for (const page of murderer ? ghostPages(murderer, Date.now()) : []) {
            await breathe(signal);
            if (!page) continue;
            const { width, height, grey } = page;
            fog.push(writer.addPicture(encodeGreyPng(width, height, grey, 1), 'png'));
            await step();
          }
          writer.addFrames(fog);
          addPage(writer, book.after, faces);
        });
        return (await putOnShelf(file)).id;
      } finally {
        const folder = trickFolder();
        if (folder.exists) folder.delete();
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.items() }),
  });
}

function addPage(writer: EpubWriter, { title, body, face }: MysteryPage, faces: readonly Grey[]) {
  const photo = face === undefined ? undefined : faces[face];
  const picture = photo
    ? `<p class="page"><img src="${writer.addPicture(png(resized(photo, FACE.width, FACE.height)), 'png')}" alt=""/></p>`
    : '';
  writer.addChapter({ title, body: picture + body });
}
