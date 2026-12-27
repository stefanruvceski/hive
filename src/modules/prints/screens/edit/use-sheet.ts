import { useRef, useState } from 'react';

import { changed, type History, redone, startHistory, undone } from '../../domain/history';
import type { Sheet } from '../../domain/sheet';

/** Changes of the same thing closer together than this are one step: one slide of a slider. */
const SAME_STEP_MS = 900;

export type ChangeSheet = (change: (sheet: Sheet) => Sheet, same?: string) => void;

export type SheetHistory = {
  sheet: Sheet;
  /** `same` names what a slider changes, so that sliding it is undone in one go. */
  change: ChangeSheet;
  undo: (() => void) | null;
  redo: (() => void) | null;
};

/** The sheet being made, with everything that was done to it. */
export function useSheet(first: Sheet): SheetHistory {
  const [history, setHistory] = useState<History<Sheet>>(() => startHistory(first));
  const last = useRef<{ same: string; at: number } | null>(null);

  const change: ChangeSheet = (edit, same) => {
    const now = Date.now();
    const before = last.current;
    const joined = same !== undefined && before?.same === same && now - before.at < SAME_STEP_MS;
    last.current = same === undefined ? null : { same, at: now };
    setHistory((current) => changed(current, edit(current.present), joined));
  };
  const step = (move: (current: History<Sheet>) => History<Sheet>) => () => {
    last.current = null;
    setHistory(move);
  };

  return {
    sheet: history.present,
    change,
    undo: history.past.length > 0 ? step(undone) : null,
    redo: history.future.length > 0 ? step(redone) : null,
  };
}
