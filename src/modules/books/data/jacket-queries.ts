// The cover of a book for the reader's lock screen: how it will look, and the picture that goes there.
import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { File } from 'expo-file-system';

import { breathe } from '@/utils/breathe';
import { encodeGreyPng } from '@/utils/grey-png';

import { fullCover, inTemporaryFolder } from './files';
import { booksKeys } from './keys';
import { trickFolder } from './photo';
import { middleOf } from './pixels';
import { type BookItem, putOnShelf } from './shelf-queries';
import type { Grey } from '../domain/ghost';
import { ART, coverJacket, madeJacket } from '../domain/jacket';

export type JacketPlan = {
  item: Pick<BookItem, 'id' | 'title' | 'author' | 'file' | 'format'>;
  /** Whose: the book's own cover, or one Hive draws. */
  look: 'book' | 'made';
  /** Which of its drawings. */
  turn: number;
};

/** The book's cover in the shape of the lock screen, or null. */
async function artOf(item: JacketPlan['item'], signal?: AbortSignal): Promise<Grey | null> {
  const cover = await fullCover(item);
  if (!cover) return null;
  return inTemporaryFolder(async (folder) => {
    const file = new File(folder, 'cover');
    file.create();
    await file.write(cover);
    return middleOf(file.uri, ART, () => breathe(signal)).catch(() => null);
  });
}

async function jacketOf({ item, look, turn }: JacketPlan, signal?: AbortSignal) {
  const art = look === 'book' ? await artOf(item, signal) : null;
  await breathe(signal);
  const { width, height, grey } = art ? coverJacket(item, art) : madeJacket(item, turn);
  await breathe(signal);
  return { png: encodeGreyPng(width, height, grey, 1), isMade: art === null };
}

/** What the pictures to look at are called, among the other things on their way to the shelf. */
const SAMPLE = 'jacket-';

/** They go when the screen is left. */
export function forgetJackets(): void {
  const folder = trickFolder();
  if (!folder.exists) return;
  for (const file of folder.list()) {
    if (file instanceof File && file.name.startsWith(SAMPLE)) file.delete();
  }
}

const jacketQuery = ({ item, look, turn }: JacketPlan) =>
  queryOptions({
    queryKey: booksKeys.jacket(item, look, turn),
    queryFn: async ({ signal }) => {
      const { png, isMade } = await jacketOf({ item, look, turn }, signal);
      trickFolder().create({ intermediates: true, idempotent: true });
      // A new name each time: a picture is remembered by its address.
      const file = new File(trickFolder(), `${SAMPLE}${Date.now()}-${turn}.png`);
      file.create();
      await file.write(png);
      return { uri: file.uri, isMade };
    },
    // The file is gone with the screen, so its address is worth nothing later.
    gcTime: 0,
    staleTime: Infinity,
    networkMode: 'always',
  });

/** The lock screen with this book on it. `isMade` when Hive drew it, also because there is no cover. */
export const useJacket = (plan: JacketPlan) =>
  useQuery({ ...jacketQuery(plan), placeholderData: keepPreviousData });

/** Puts the picture on the shelf, from where it is sent like any other, and gives its id. */
export function useMakeJacket() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (plan: JacketPlan): Promise<string> => {
      const { png } = await jacketOf(plan);
      const { title, author } = plan.item;
      return inTemporaryFolder(async (folder) => {
        const file = new File(folder, 'cover.png');
        file.create();
        await file.write(png);
        return (await putOnShelf(file, { title: `Cover: ${title}`, author })).id;
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.items() }),
  });
}
