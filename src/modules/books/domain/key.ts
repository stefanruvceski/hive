// Ključ ("The Key"): a word game for two teams on the owner's own photos. The phone shows 20 photos and
// the e-reader shows whose they are; the number of the reader's page is all the two have in common. Here:
// the key a number stands for, and every move of the game. Pure; tested in key.test.ts. ADR 0021.

import { dice } from './ghost';

/** The board, on the phone and on the reader's page: the first row lies under the thick bar. */
export const KEY_GRID = { columns: 4, rows: 5 } as const;
export const CARDS = KEY_GRID.columns * KEY_GRID.rows;

/** The keys of the book: the first for two teams, the rest for a table that plays together. */
export const KEYS = { teams: 150, duo: 50 } as const;
export const LAST_KEY = KEYS.teams + KEYS.duo;
/** Words the captain may say when everyone plays together. */
export const DUO_CLUES = 7;

/** Crni and Beli. */
export type Team = 'black' | 'white';
/** Whose a photo is: a team's, nobody's, or the one that loses the game. */
export type Cell = Team | 'neutral' | 'x';
export type KeyMode = 'teams' | 'duo';

export type Key = {
  number: number;
  mode: KeyMode;
  /** The team with one photo more. Together, everyone is Crni. */
  starts: Team;
  /** Row by row from the bar, each row from the left. */
  cells: readonly Cell[];
};

/** How many photos of each kind a key has; the team that starts has one more. */
export const KEY_COUNTS = {
  teams: { first: 8, second: 7, neutral: 4, x: 1 },
  duo: { first: 9, second: 0, neutral: 8, x: 3 },
} as const;

/** Numbers from 0 to 1, like Math.random. */
export type Roll = () => number;

function shuffled<T>(list: readonly T[], roll: Roll): T[] {
  const out = [...list];
  for (let last = out.length - 1; last > 0; last -= 1) {
    const other = Math.floor(roll() * (last + 1));
    [out[last], out[other]] = [out[other] as T, out[last] as T];
  }
  return out;
}

export const isKeyNumber = (number: number): boolean =>
  Number.isInteger(number) && number >= 1 && number <= LAST_KEY;

/** What was typed as the number of a page; null when the book has no such key. */
export function readKeyNumber(typed: string): number | null {
  const digits = typed.trim();
  if (!/^\d{1,3}$/.test(digits)) return null;
  const number = Number(digits);
  return isKeyNumber(number) ? number : null;
}

const other = (team: Team): Team => (team === 'black' ? 'white' : 'black');

/** The key of a page. The book and the phone both ask here, so they always agree. */
export function keyOf(number: number): Key {
  const mode: KeyMode = number <= KEYS.teams ? 'teams' : 'duo';
  // Odd pages: Crni start.
  const starts: Team = mode === 'duo' || number % 2 === 1 ? 'black' : 'white';
  const counts = KEY_COUNTS[mode];
  const cells: Cell[] = [
    ...Array.from({ length: counts.first }, () => starts),
    ...Array.from({ length: counts.second }, () => other(starts)),
    ...Array.from({ length: counts.neutral }, () => 'neutral' as const),
    ...Array.from({ length: counts.x }, () => 'x' as const),
  ];
  // Neighbouring numbers must not give neighbouring keys.
  return { number, mode, starts, cells: shuffled(cells, dice(Math.imul(number, 0x9e3779b1))) };
}

/** The photos of one game: 20 of the pool, by lot. Fewer when the pool is too small. */
export const dealPhotos = (pool: readonly string[], roll: Roll): string[] =>
  shuffled(pool, roll).slice(0, CARDS);

export type Ending = {
  /** Null when everyone lost together. */
  winner: Team | null;
  /** All of a team's photos are open, the X was opened, or the words ran out. */
  why: 'all' | 'x' | 'clues';
};

export type Game = {
  key: Key;
  open: readonly boolean[];
  turn: Team;
  /** Photos opened since the captain's last word. */
  opened: number;
  /** Only counted when everyone plays together. */
  cluesLeft: number;
  ending: Ending | null;
};

export const startGame = (key: Key): Game => ({
  key,
  open: key.cells.map(() => false),
  turn: key.starts,
  opened: 0,
  cluesLeft: DUO_CLUES,
  ending: null,
});

/** Photos of a team that are still closed. */
export const leftOf = ({ key, open }: Game, team: Team): number =>
  key.cells.filter((cell, index) => cell === team && !open[index]).length;

/** The word is spent: the other team is on, or one word fewer is left. */
function pass(game: Game): Game {
  if (game.key.mode === 'teams') return { ...game, turn: other(game.turn), opened: 0 };
  const cluesLeft = game.cluesLeft - 1;
  const ending: Ending | null = cluesLeft === 0 ? { winner: null, why: 'clues' } : null;
  return { ...game, opened: 0, cluesLeft, ending };
}

/** Opens a photo for the team whose turn it is. A photo that is open, or a game that is over, stays. */
export function openCard(game: Game, index: number): Game {
  const cell = game.key.cells[index];
  if (game.ending || cell === undefined || game.open[index]) return game;
  const after: Game = { ...game, open: game.open.map((is, at) => is || at === index) };
  if (cell === 'x') {
    const winner = game.key.mode === 'teams' ? other(game.turn) : null;
    return { ...after, ending: { winner, why: 'x' } };
  }
  if (cell === 'neutral') return pass(after);
  // Also the other team's last photo, opened for them.
  if (leftOf(after, cell) === 0) return { ...after, ending: { winner: cell, why: 'all' } };
  return cell === game.turn ? { ...after, opened: game.opened + 1 } : pass(after);
}

/** A team stops by itself, after at least one photo. */
export const canEndTurn = (game: Game): boolean => !game.ending && game.opened > 0;

export const endTurn = (game: Game): Game => (canEndTurn(game) ? pass(game) : game);
