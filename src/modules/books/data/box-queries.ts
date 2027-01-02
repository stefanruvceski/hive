// The Picco that is connected for letters: workouts go to it and come back (ADR 0023).
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keepPiccoBox, knockAtPiccoBox, readPiccoBox } from '@/lib/picco-box';
import { ServiceError } from '@/lib/service-error';
import { readInvitation } from '@/utils/picco-invitation';

import { booksKeys } from './keys';

/** Only where its letters go, never the word or the key. */
const boxQuery = () =>
  queryOptions({
    queryKey: booksKeys.box(),
    queryFn: async (): Promise<{ host: string } | null> => {
      const box = await readPiccoBox();
      return box ? { host: new URL(box.server).host } : null;
    },
  });

export const usePiccoBox = () => useQuery(boxQuery());

/** Takes the code scanned from the Picco, once its server lets this phone in. */
export function useConnectPicco() {
  const queryClient = useQueryClient();
  return useMutation({
    // The key must not stay behind in the mutation cache.
    gcTime: 0,
    mutationFn: async (code: string) => {
      const box = readInvitation(code);
      if (!box) {
        throw new ServiceError('That isn’t the code from the Picco. On it, open Trening first.');
      }
      await knockAtPiccoBox(box);
      await keepPiccoBox(code);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.box() }),
  });
}

export function useForgetPicco() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => keepPiccoBox(null),
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.box() }),
  });
}
