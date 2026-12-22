import type { WalletCard } from './queries';
import { undoStack } from './undo-stack';

// Deleted cards, kept so the list can offer Undo after the card screen closed.
const deleted = undoStack<WalletCard>();

/** Remembers a deleted card on top of the earlier ones; null forgets them all. */
export const rememberDeletedCard = deleted.remember;
/** Takes the last one off (it was put back), which offers the one before it. */
export const forgetDeletedCard = deleted.pop;
export const useDeletedCard = deleted.useLast;
