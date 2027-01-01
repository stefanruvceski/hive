import type { ThemeColor } from '@/constants/theme';

import type { Cell } from '../../../domain/key';

type Look = { color: ThemeColor; ink: ThemeColor; word: string };

/**
 * How an open photo is covered: its color, and the word on it, so color is never the only sign. The two
 * teams keep their Serbian names: those are the words said at the table and printed in the book.
 */
export const cellLook = {
  black: { color: 'keyBlack', ink: 'keyWhite', word: 'Crni' },
  white: { color: 'keyWhite', ink: 'keyBlack', word: 'Beli' },
  neutral: { color: 'keyNeutral', ink: 'keyBlack', word: 'Nobody' },
  x: { color: 'keyLoses', ink: 'keyWhite', word: 'X' },
} as const satisfies Record<Cell, Look>;
