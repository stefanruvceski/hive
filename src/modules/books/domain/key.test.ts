import {
  canEndTurn,
  CARDS,
  type Cell,
  dealPhotos,
  DUO_CLUES,
  endTurn,
  type Game,
  type Key,
  KEY_COUNTS,
  keyOf,
  KEYS,
  LAST_KEY,
  leftOf,
  openCard,
  readKeyNumber,
  startGame,
} from './key';

const numbers = Array.from({ length: LAST_KEY }, (_, index) => index + 1);
const count = (cells: readonly Cell[], kind: Cell) => cells.filter((cell) => cell === kind).length;
const placesOf = ({ cells }: Key, kind: Cell) =>
  cells.flatMap((cell, index) => (cell === kind ? [index] : []));
/** Opens the photos one after the other. */
const opening = (game: Game, places: readonly number[]) => places.reduce(openCard, game);

/** A key laid out by hand: four rows of a kind, so a test says which photo it opens. */
const teamsKey: Key = {
  number: 1,
  mode: 'teams',
  starts: 'black',
  cells: [
    ...Array.from({ length: 8 }, () => 'black' as const),
    ...Array.from({ length: 7 }, () => 'white' as const),
    ...Array.from({ length: 4 }, () => 'neutral' as const),
    'x',
  ],
};
const duoKey: Key = {
  number: 151,
  mode: 'duo',
  starts: 'black',
  cells: [
    ...Array.from({ length: 9 }, () => 'black' as const),
    ...Array.from({ length: 8 }, () => 'neutral' as const),
    ...Array.from({ length: 3 }, () => 'x' as const),
  ],
};
const BLACK = placesOf(teamsKey, 'black');
const WHITE = placesOf(teamsKey, 'white');
const NEUTRAL = 15;
const X = 19;

describe('a key', () => {
  it('is the same for the same number, on the reader and on the phone', () => {
    for (const number of numbers) expect(keyOf(number)).toEqual(keyOf(number));
    // Worked out here once: a change to the lot would make every book on a reader wrong.
    expect(
      keyOf(7)
        .cells.map((cell) => cell[0])
        .join(''),
    ).toBe('wwbbbwnbwbxnbwnwbwbn');
    expect(
      keyOf(163)
        .cells.map((cell) => cell[0])
        .join(''),
    ).toBe('nbxbnbbnbbnxbbxbnnnn');
  });

  it.each(numbers.slice(0, KEYS.teams))('%i is for two teams', (number) => {
    const { mode, starts, cells } = keyOf(number);
    expect(cells).toHaveLength(CARDS);
    expect(mode).toBe('teams');
    // Odd pages: Crni start, and the team that starts has one photo more.
    expect(starts).toBe(number % 2 === 1 ? 'black' : 'white');
    expect(count(cells, starts)).toBe(KEY_COUNTS.teams.first);
    expect(count(cells, starts === 'black' ? 'white' : 'black')).toBe(KEY_COUNTS.teams.second);
    expect(count(cells, 'neutral')).toBe(4);
    expect(count(cells, 'x')).toBe(1);
  });

  it.each(numbers.slice(KEYS.teams))('%i is for a table that plays together', (number) => {
    const { mode, starts, cells } = keyOf(number);
    expect(cells).toHaveLength(CARDS);
    expect({ mode, starts }).toEqual({ mode: 'duo', starts: 'black' });
    expect(count(cells, 'black')).toBe(9);
    expect(count(cells, 'white')).toBe(0);
    expect(count(cells, 'neutral')).toBe(8);
    expect(count(cells, 'x')).toBe(3);
  });

  it('differs from every other key of its kind', () => {
    const drawn = numbers.map((number) => keyOf(number).cells.join());
    expect(new Set(drawn).size).toBe(LAST_KEY);
  });

  it('is only read from a number the book has', () => {
    expect(readKeyNumber(' 37 ')).toBe(37);
    expect(readKeyNumber('200')).toBe(LAST_KEY);
    for (const typed of ['', '0', '201', '3.5', '-4', 'abc', '1e2', '0007']) {
      expect(readKeyNumber(typed)).toBeNull();
    }
  });
});

describe('the photos of a game', () => {
  it('are twenty of the pool by lot, none twice', () => {
    const pool = Array.from({ length: 50 }, (_, index) => `photo-${index}`);
    let state = 7;
    const roll = () => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return state / 2147483648;
    };
    const first = dealPhotos(pool, roll);
    const second = dealPhotos(pool, roll);
    expect(first).toHaveLength(CARDS);
    expect(new Set(first).size).toBe(CARDS);
    expect(first.every((photo) => pool.includes(photo))).toBe(true);
    expect(second).not.toEqual(first);
    expect(pool[0]).toBe('photo-0');
    expect(dealPhotos(pool.slice(0, 3), roll)).toHaveLength(3);
  });
});

describe('a game of two teams', () => {
  it('starts with the team that has one photo more, and nothing open', () => {
    const game = startGame(teamsKey);
    expect(game).toMatchObject({ turn: 'black', opened: 0, ending: null });
    expect(game.open).toEqual(Array.from({ length: CARDS }, () => false));
    expect([leftOf(game, 'black'), leftOf(game, 'white')]).toEqual([8, 7]);
    expect(startGame(keyOf(2)).turn).toBe('white');
    // Nothing to end before the first photo.
    expect(canEndTurn(game)).toBe(false);
    expect(endTurn(game)).toBe(game);
  });

  it('lets a team go on after its own photo, and stop when it wants', () => {
    const one = openCard(startGame(teamsKey), BLACK[0] ?? 0);
    expect(one).toMatchObject({ turn: 'black', opened: 1, ending: null });
    expect(leftOf(one, 'black')).toBe(7);
    const two = openCard(one, BLACK[1] ?? 0);
    expect(two).toMatchObject({ turn: 'black', opened: 2 });
    expect(canEndTurn(two)).toBe(true);
    expect(endTurn(two)).toMatchObject({ turn: 'white', opened: 0, ending: null });
  });

  it('ends the turn on a photo that is nobody’s or the other team’s', () => {
    const start = startGame(teamsKey);
    expect(openCard(start, NEUTRAL)).toMatchObject({ turn: 'white', opened: 0, ending: null });
    const gift = openCard(openCard(start, BLACK[0] ?? 0), WHITE[0] ?? 0);
    expect(gift).toMatchObject({ turn: 'white', opened: 0, ending: null });
    // It still counts for the team it belongs to.
    expect(leftOf(gift, 'white')).toBe(6);
    expect(openCard(gift, NEUTRAL).turn).toBe('black');
  });

  it('leaves a photo that is open, or is not there, as it was', () => {
    const game = openCard(startGame(teamsKey), BLACK[0] ?? 0);
    expect(openCard(game, BLACK[0] ?? 0)).toBe(game);
    expect(openCard(game, CARDS)).toBe(game);
    expect(openCard(game, -1)).toBe(game);
  });

  it('is won by the team whose last photo is opened, whoever opens it', () => {
    const won = opening(startGame(teamsKey), BLACK);
    expect(won.ending).toEqual({ winner: 'black', why: 'all' });
    // Beli have one photo left, and Crni open it for them.
    const close = opening(openCard(startGame(teamsKey), NEUTRAL), WHITE.slice(0, 6));
    expect(close).toMatchObject({ turn: 'white', ending: null });
    const given = openCard(endTurn(close), WHITE[6] ?? 0);
    expect(given.ending).toEqual({ winner: 'white', why: 'all' });
    // Nothing moves after the end.
    expect(openCard(won, NEUTRAL)).toBe(won);
    expect(endTurn(won)).toBe(won);
    expect(canEndTurn(won)).toBe(false);
  });

  it('is lost at once by the team that opens the X', () => {
    expect(openCard(startGame(teamsKey), X).ending).toEqual({ winner: 'white', why: 'x' });
    const later = openCard(openCard(startGame(teamsKey), NEUTRAL), X);
    expect(later.ending).toEqual({ winner: 'black', why: 'x' });
    expect(later.open[X]).toBe(true);
  });
});

describe('a game played together', () => {
  const black = placesOf(duoKey, 'black');
  const neutral = placesOf(duoKey, 'neutral');

  it('spends a clue when the turn ends, by a wrong photo or by choice', () => {
    const start = startGame(duoKey);
    expect(start.cluesLeft).toBe(DUO_CLUES);
    const right = openCard(start, black[0] ?? 0);
    expect(right).toMatchObject({ opened: 1, cluesLeft: 7, ending: null });
    expect(endTurn(right)).toMatchObject({ opened: 0, cluesLeft: 6, turn: 'black' });
    expect(openCard(start, neutral[0] ?? 0)).toMatchObject({ opened: 0, cluesLeft: 6 });
  });

  it('is won with all nine found, even on the last clue', () => {
    const spent = opening(startGame(duoKey), neutral.slice(0, 6));
    expect(spent).toMatchObject({ cluesLeft: 1, ending: null });
    expect(opening(spent, black).ending).toEqual({ winner: 'black', why: 'all' });
  });

  it('is lost when the clues run out, or on any X', () => {
    const out = opening(startGame(duoKey), neutral.slice(0, 7));
    expect(out).toMatchObject({ cluesLeft: 0, ending: { winner: null, why: 'clues' } });
    const stopped = endTurn(
      openCard(opening(startGame(duoKey), neutral.slice(0, 6)), black[0] ?? 0),
    );
    expect(stopped.ending).toEqual({ winner: null, why: 'clues' });
    expect(leftOf(stopped, 'black')).toBe(8);
    for (const x of placesOf(duoKey, 'x')) {
      expect(openCard(startGame(duoKey), x).ending).toEqual({ winner: null, why: 'x' });
    }
  });
});
