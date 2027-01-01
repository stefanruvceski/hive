// The rules of the bomb game: every number gives another manual, so nobody learns one by heart. The
// phone plays by the number the table reads off the manual's cover. What a manual prints (`sheetsOf`) is
// all there is to know: bomb.test.ts defuses bombs from it alone. Pure; tested in bomb-manual.test.ts.
// The words are in Serbian (ADR 0022).

/** Numbers from 0 to 1, like Math.random. */
export type Roll = () => number;

export const MANUALS = { min: 1, max: 999 } as const;

/** The same numbers for the same seed. */
export function diceOf(seed: number): Roll {
  let state = (Math.round(seed) * 2654435761) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = <T>(from: readonly T[], roll: Roll): T =>
  from[Math.floor(roll() * from.length)] as T;

export function shuffled<T>(list: readonly T[], roll: Roll): T[] {
  const out = [...list];
  for (let last = out.length - 1; last > 0; last -= 1) {
    const other = Math.floor(roll() * (last + 1));
    [out[last], out[other]] = [out[other] as T, out[last] as T];
  }
  return out;
}

export const bombKinds = ['wires', 'symbols', 'knocks', 'face', 'words', 'switches'] as const;
export type BombKind = (typeof bombKinds)[number];

/** What a puzzle is called on the bomb, and so at the table. */
export const kindNames: Record<BombKind, string> = {
  wires: 'ŽICE',
  symbols: 'ZNACI',
  knocks: 'KUCANJE',
  face: 'LICE',
  words: 'REČI',
  switches: 'PREKIDAČI',
};

export const wireColors = ['red', 'blue', 'yellow', 'green', 'white', 'black'] as const;
export type WireColor = (typeof wireColors)[number];

/** A colour as the wire that is one, the wire the bomb has, and two wires of it. */
export const colorWords: Record<WireColor, { is: string; has: string; two: string }> = {
  red: { is: 'CRVENA', has: 'CRVENU', two: 'CRVENE' },
  blue: { is: 'PLAVA', has: 'PLAVU', two: 'PLAVE' },
  yellow: { is: 'ŽUTA', has: 'ŽUTU', two: 'ŽUTE' },
  green: { is: 'ZELENA', has: 'ZELENU', two: 'ZELENE' },
  white: { is: 'BELA', has: 'BELU', two: 'BELE' },
  black: { is: 'CRNA', has: 'CRNU', two: 'CRNE' },
};

export const WIRES = { min: 3, max: 5 } as const;

export type WireTest =
  | { kind: 'has' | 'first' | 'last' | 'two'; of: WireColor }
  | { kind: 'count'; count: number }
  | { kind: 'else' };
export type WireCut =
  | { kind: 'at'; at: 0 | 1 | 2 }
  | { kind: 'last' }
  | { kind: 'first-of' | 'last-of'; of: WireColor };
export type WireRule = { test: WireTest; cut: WireCut };

/** The button words of the knocking puzzle: the sounds a toy makes. */
export const knockWords = ['BUĆ', 'ZVEK', 'TRES', 'PUF'] as const;
/** Knocks in a group: the first group picks the row, the second the column. */
export const KNOCKS = 3;

/** Twelve words a letter apart, to be said exactly. */
export const soundWords = [
  'KOSA',
  'KOZA',
  'KORA',
  'KOLA',
  'KASA',
  'KAŠA',
  'KIŠA',
  'KUĆA',
  'KUČE',
  'KUKA',
  'KUPA',
  'KULA',
] as const;

export const SYMBOLS = 12;
export const FACES = 6;
export const LAMPS = 3;
export const SWITCHES = 4;

export type Manual = {
  number: number;
  /** Asked in order; the last one is always true. */
  wires: WireRule[];
  /** The number printed beside each symbol, 1 to 12. */
  symbols: number[];
  /** Which word for the knocks, by row and column. */
  knocks: number[][];
  /** The last digit of the clock at which each face is to be touched. */
  faces: number[];
  /** Which word to press for the word on the display. */
  words: number[];
  /** For every way the three lamps can be lit (a bit a lamp), the four switches: true is up. */
  switches: boolean[][];
};

const ordinals = ['GORNJU', 'DRUGU', 'TREĆU'] as const;

export function wireTestText(test: WireTest): string {
  if (test.kind === 'else') return 'NIŠTA OD TOGA?';
  if (test.kind === 'count') return `TAČNO ${test.count} ${test.count === 5 ? 'ŽICA' : 'ŽICE'}?`;
  const word = colorWords[test.of];
  if (test.kind === 'has') return `IMA ${word.has}?`;
  if (test.kind === 'first') return `GORNJA JE ${word.is}?`;
  if (test.kind === 'last') return `DONJA JE ${word.is}?`;
  return `BAR DVE ${word.two}?`;
}

export function wireCutText(cut: WireCut): string {
  if (cut.kind === 'at') return `SECI ${ordinals[cut.at]}`;
  if (cut.kind === 'last') return 'SECI DONJU';
  return `SECI ${cut.kind === 'first-of' ? 'GORNJU' : 'DONJU'} ${colorWords[cut.of].has}`;
}

export function wireTestHolds(test: WireTest, wires: readonly WireColor[]): boolean {
  if (test.kind === 'else') return true;
  if (test.kind === 'count') return wires.length === test.count;
  const same = wires.filter((color) => color === test.of).length;
  if (test.kind === 'has') return same > 0;
  if (test.kind === 'first') return wires[0] === test.of;
  if (test.kind === 'last') return wires.at(-1) === test.of;
  return same >= 2;
}

/** Which wire a cut means, from 0; -1 when the bomb has no such wire. */
export function wireCutAt(cut: WireCut, wires: readonly WireColor[]): number {
  if (cut.kind === 'at') return cut.at;
  if (cut.kind === 'last') return wires.length - 1;
  return cut.kind === 'first-of' ? wires.indexOf(cut.of) : wires.lastIndexOf(cut.of);
}

export function randomWires(roll: Roll): WireColor[] {
  const count = WIRES.min + Math.floor(roll() * (WIRES.max - WIRES.min + 1));
  return Array.from({ length: count }, () => pick(wireColors, roll));
}

/**
 * What is asked about a colour. Never whether the bomb has none: "no" to that means yes, and the
 * table would argue about grammar. After each of these the bomb surely has a wire of that colour.
 */
const colorTests = ['has', 'first', 'last', 'two'] as const;

function randomCut(test: WireTest, roll: Roll): WireCut {
  if (test.kind !== 'else' && test.kind !== 'count' && roll() < 0.4) {
    return { kind: roll() < 0.5 ? 'first-of' : 'last-of', of: test.of };
  }
  const at = Math.floor(roll() * 4);
  return at === 3 ? { kind: 'last' } : { kind: 'at', at: at as 0 | 1 | 2 };
}

function randomTest(roll: Roll): WireTest {
  if (roll() < 0.2) return { kind: 'count', count: WIRES.min + Math.floor(roll() * 3) };
  return { kind: pick(colorTests, roll), of: pick(wireColors, roll) };
}

/** Rules 1 to 4 are questions, the fifth is what is left. */
const ASKED = 4;
/** Every rule decides at least this share of bombs: none is there for nothing. */
const LEAST = 0.05;
const TRIED = 240;

/** How often each rule is the first that holds, over many bombs. */
export function wireRuleShares(rules: readonly WireRule[], roll: Roll): number[] {
  const hits = rules.map(() => 0);
  for (let bomb = 0; bomb < TRIED; bomb += 1) {
    const wires = randomWires(roll);
    const first = rules.findIndex(({ test }) => wireTestHolds(test, wires));
    if (first >= 0) hits[first] = (hits[first] ?? 0) + 1;
  }
  return hits.map((count) => count / TRIED);
}

/** When no lot gives rules worth printing: these do. */
const spareWires: WireRule[] = [
  { test: { kind: 'last', of: 'white' }, cut: { kind: 'at', at: 1 } },
  { test: { kind: 'two', of: 'red' }, cut: { kind: 'last-of', of: 'red' } },
  { test: { kind: 'count', count: 3 }, cut: { kind: 'last' } },
  { test: { kind: 'has', of: 'blue' }, cut: { kind: 'first-of', of: 'blue' } },
  { test: { kind: 'else' }, cut: { kind: 'at', at: 2 } },
];

function wireRules(roll: Roll): WireRule[] {
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const rules: WireRule[] = [];
    while (rules.length < ASKED) {
      const test = randomTest(roll);
      const text = wireTestText(test);
      if (rules.some((rule) => wireTestText(rule.test) === text)) continue;
      rules.push({ test, cut: randomCut(test, roll) });
    }
    rules.push({ test: { kind: 'else' }, cut: randomCut({ kind: 'else' }, roll) });
    const cuts = new Set(rules.map(({ cut }) => wireCutText(cut)));
    if (cuts.size < 3) continue;
    if (wireRuleShares(rules, roll).every((share) => share >= LEAST)) return rules;
  }
  return spareWires;
}

const count = (length: number) => Array.from({ length }, (_, index) => index);

/** The manual with this number: always the same one. */
export function manualOf(number: number): Manual {
  const roll = diceOf(number);
  const wires = wireRules(roll);
  const symbols = shuffled(
    count(SYMBOLS).map((index) => index + 1),
    roll,
  );
  // Every word is somewhere in the table.
  const cells = shuffled(
    count(KNOCKS * KNOCKS).map((index) =>
      index < knockWords.length ? index : Math.floor(roll() * knockWords.length),
    ),
    roll,
  );
  const knocks = count(KNOCKS).map((row) => cells.slice(row * KNOCKS, (row + 1) * KNOCKS));
  const faces = shuffled(count(10), roll).slice(0, FACES);
  const words = count(soundWords.length).map((from) => {
    const to = Math.floor(roll() * (soundWords.length - 1));
    return to >= from ? to + 1 : to;
  });
  const switches = shuffled(count(1 << SWITCHES), roll)
    .slice(0, 1 << LAMPS)
    .map((bits) => count(SWITCHES).map((at) => (bits & (1 << at)) !== 0));
  return { number, wires, symbols, knocks, faces, words, switches };
}

/** A number for a new manual. */
export const randomManual = (roll: Roll): number =>
  MANUALS.min + Math.floor(roll() * (MANUALS.max - MANUALS.min + 1));

/** The number as typed at the table, or null when no manual has it. */
export function manualNumber(typed: string): number | null {
  if (!/^\d{1,3}$/.test(typed.trim())) return null;
  const number = Number(typed.trim());
  return number >= MANUALS.min && number <= MANUALS.max ? number : null;
}

/** One page of the manual, as it is printed: nothing else is known at the table. */
export type Sheet =
  | { kind: 'cover'; number: number }
  | { kind: 'how' }
  | { kind: 'index'; rows: { name: string; page: number }[] }
  | { kind: 'wires'; page: number; rules: { ask: string; cut: string }[] }
  | { kind: 'symbols'; page: number; cells: { symbol: number; number: number }[] }
  | { kind: 'knocks'; page: number; rows: string[][] }
  | { kind: 'face'; page: number; cells: { face: number; digit: number }[] }
  | { kind: 'words'; page: number; pairs: { shown: string; press: string }[] }
  | { kind: 'switches'; page: number; rows: { lamps: boolean[]; switches: boolean[] }[] }
  | { kind: 'end' };

/** The cover, how to play and the index come before the first puzzle. */
const FIRST_PAGE = 4;
export const pageOf = (kind: BombKind): number => FIRST_PAGE + bombKinds.indexOf(kind);

/** The pages of a manual, in the order they are turned. */
export function sheetsOf(manual: Manual): Sheet[] {
  return [
    { kind: 'cover', number: manual.number },
    { kind: 'how' },
    {
      kind: 'index',
      rows: bombKinds.map((kind) => ({ name: kindNames[kind], page: pageOf(kind) })),
    },
    {
      kind: 'wires',
      page: pageOf('wires'),
      rules: manual.wires.map(({ test, cut }) => ({
        ask: wireTestText(test),
        cut: wireCutText(cut),
      })),
    },
    {
      kind: 'symbols',
      page: pageOf('symbols'),
      // In the order of the drawings, so a symbol is always in the same place.
      cells: manual.symbols.map((number, symbol) => ({ symbol, number })),
    },
    {
      kind: 'knocks',
      page: pageOf('knocks'),
      rows: manual.knocks.map((row) => row.map((word) => knockWords[word] ?? '')),
    },
    {
      kind: 'face',
      page: pageOf('face'),
      cells: manual.faces.map((digit, face) => ({ face, digit })),
    },
    {
      kind: 'words',
      page: pageOf('words'),
      pairs: manual.words.map((press, shown) => ({
        shown: soundWords[shown] ?? '',
        press: soundWords[press] ?? '',
      })),
    },
    {
      kind: 'switches',
      page: pageOf('switches'),
      rows: manual.switches.map((switches, lit) => ({
        lamps: count(LAMPS).map((lamp) => (lit & (1 << lamp)) !== 0),
        switches,
      })),
    },
    { kind: 'end' },
  ];
}
