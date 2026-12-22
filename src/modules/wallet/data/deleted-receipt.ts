import type { Receipt } from './receipt-store';
import { undoStack } from './undo-stack';

// Deleted receipts, kept so the list can offer Undo after the receipt's screen closed.
const deleted = undoStack<Receipt>();

/** Remembers a deleted receipt on top of the earlier ones; null forgets them all. */
export const rememberDeletedReceipt = deleted.remember;
/** Takes the last one off (it was put back), which offers the one before it. */
export const forgetDeletedReceipt = deleted.pop;
export const useDeletedReceipt = deleted.useLast;
