import type { ComponentProps } from 'react';

import { UndoBar as SharedUndoBar } from '@/components/ui/undo-bar';

export { undoMs } from '@/components/ui/undo-bar';

/** The shared undo bar with the ids of the Habits list (`habits-undo`, `habits-undo-message`). */
export function UndoBar(props: Omit<ComponentProps<typeof SharedUndoBar>, 'idPrefix'>) {
  return <SharedUndoBar {...props} idPrefix="habits" />;
}
