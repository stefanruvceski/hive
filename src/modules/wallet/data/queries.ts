import {
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { eq, sql } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';

import { rememberDeletedCard } from './deleted-card';
import { walletCards } from './schema';
import { sortCards } from '../domain/card-order';
import { newId } from '../domain/ids';

export type WalletCard = typeof walletCards.$inferSelect;

// Hierarchical key factory — every key for this module comes from here (07 §1).
export const walletKeys = {
  all: ['wallet'] as const,
  cards: () => [...walletKeys.all, 'cards'] as const,
  card: (id: string) => [...walletKeys.all, 'card', id] as const,
};

/**
 * After a card changed: the list, and that card's own screen. Never `walletKeys.all`: that would
 * read every receipt again, at the till, just because a card was opened.
 */
const refreshCards = (client: QueryClient, id?: string) =>
  Promise.all([
    client.invalidateQueries({ queryKey: walletKeys.cards() }),
    client.invalidateQueries({ queryKey: walletKeys.card(topCard) }),
    ...(id === undefined ? [] : [client.invalidateQueries({ queryKey: walletKeys.card(id) })]),
  ]);

/** All cards, pinned first, then last used, then newest. */
export const cardsQuery = () =>
  queryOptions({
    queryKey: walletKeys.cards(),
    queryFn: async (): Promise<WalletCard[]> => sortCards(getDb().select().from(walletCards).all()),
  });

/** Instead of an id: the first card of the list (pinned, else last used), for a shortcut from Home. */
export const topCard = 'top';

export const cardQuery = (id: string) =>
  queryOptions({
    queryKey: walletKeys.card(id),
    queryFn: async (): Promise<WalletCard | null> =>
      id === topCard
        ? (sortCards(getDb().select().from(walletCards).all())[0] ?? null)
        : (getDb().select().from(walletCards).where(eq(walletCards.id, id)).get() ?? null),
  });

export function useCards() {
  return useQuery(cardsQuery());
}

export function useCard(id: string) {
  return useQuery(cardQuery(id));
}

export type CardDraft = {
  name: string;
  number: string;
  format: string;
  color: string;
  note: string;
};

export function useCreateCard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (draft: CardDraft): Promise<string> => {
      const id = newId();
      getDb()
        .insert(walletCards)
        .values({
          id,
          name: draft.name.trim(),
          number: draft.number.trim(),
          format: draft.format,
          color: draft.color,
          note: draft.note.trim(),
          addedAt: Date.now(),
        })
        .run();
      return id;
    },
    onSuccess: () => refreshCards(queryClient),
  });
}

/** Changes a saved card; its uses, pin and age stay. */
export function useUpdateCard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...draft }: CardDraft & { id: string }): Promise<void> => {
      getDb()
        .update(walletCards)
        .set({
          name: draft.name.trim(),
          number: draft.number.trim(),
          format: draft.format,
          color: draft.color,
          note: draft.note.trim(),
        })
        .where(eq(walletCards.id, id))
        .run();
    },
    onSuccess: (_, { id }) => refreshCards(queryClient, id),
  });
}

// Outside the hook: React Compiler does not compile a function with a tagged template in it.
const oneMoreUse = () => sql`${walletCards.uses} + 1`;

/** Opening a card counts as a use: it moves up the list. */
export function useOpenCard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      getDb()
        .update(walletCards)
        .set({ lastUsed: Date.now(), uses: oneMoreUse() })
        .where(eq(walletCards.id, id))
        .run();
    },
    onSuccess: (_, id) => refreshCards(queryClient, id),
  });
}

export function usePinCard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, pinned }: { id: string; pinned: boolean }): Promise<void> => {
      getDb().update(walletCards).set({ pinned }).where(eq(walletCards.id, id)).run();
    },
    onSuccess: (_, { id }) => refreshCards(queryClient, id),
  });
}

/** Deletes the card and hands the row back so the caller can offer Undo. */
export function useDeleteCard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<WalletCard | null> => {
      const db = getDb();
      const row = db.select().from(walletCards).where(eq(walletCards.id, id)).get() ?? null;
      db.delete(walletCards).where(eq(walletCards.id, id)).run();
      return row;
    },
    onSuccess: (_, id) => refreshCards(queryClient, id),
  });
}

/** Undo of a delete: puts the very same row back. */
export function useRestoreCard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (row: WalletCard): Promise<void> => {
      getDb().insert(walletCards).values(row).onConflictDoNothing().run();
    },
    onSuccess: (_, { id }) => refreshCards(queryClient, id),
    // Not put back: this copy is the only one left, so Undo is offered again.
    onError: (_, row) => rememberDeletedCard(row),
  });
}
