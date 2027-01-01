// The bomb game on the phone: a bomb of a few puzzles drawn by lot, and what every touch does to it. One
// holds the phone, the others the manual on the e-reader (bomb-manual.ts), and nobody sees both. The
// clock is a time to end at, so a lock or a call takes nothing from it. Pure: the time comes in with
// every move; tested in bomb.test.ts. The words on the bomb are in Serbian (ADR 0022).
import {
  type BombKind,
  bombKinds,
  FACES,
  kindNames,
  KNOCKS,
  knockWords,
  LAMPS,
  type Manual,
  pick,
  randomWires,
  type Roll,
  shuffled,
  soundWords,
  SWITCHES,
  SYMBOLS,
  type WireColor,
  wireCutAt,
  wireCutText,
  wireTestHolds,
  wireTestText,
} from './bomb-manual';

export const bombLevels = ['easy', 'medium', 'hard'] as const;
export type BombLevel = (typeof bombLevels)[number];

/** How many puzzles, how long, and what a mistake takes off the clock besides a life. */
export const levels: Record<BombLevel, { puzzles: number; seconds: number; penalty: number }> = {
  easy: { puzzles: 3, seconds: 300, penalty: 0 },
  medium: { puzzles: 4, seconds: 300, penalty: 0 },
  hard: { puzzles: 5, seconds: 300, penalty: 15 },
};

/** The third mistake sets it off. */
export const MISTAKES = 3;
/** Symbols on the bomb, and words to choose from. */
export const KEYS = 4;
/** After a puzzle is solved the bomb breathes out for this long. */
const CALM = 4000;
/** A touch counts for the digit the clock showed this long ago too: the eye is slower than the clock. */
const GRACE = 300;
/** After a touch that counted, the bomb takes no other for this long: a finger that bounces is no mistake. */
export const REST = 350;

export type Puzzle =
  | { kind: 'wires'; colors: WireColor[] }
  | { kind: 'symbols'; symbols: number[] }
  /** Knocks in the first group and in the second. */
  | { kind: 'knocks'; knocks: [number, number] }
  /** Two faces, one after the other. */
  | { kind: 'face'; faces: number[] }
  /** Twice: a word on the display and four to press. */
  | { kind: 'words'; rounds: { shown: number; keys: number[] }[] }
  | { kind: 'switches'; lamps: boolean[]; start: boolean[] };

/** How far one puzzle is. */
export type Progress = {
  solved: boolean;
  /** Right touches so far. */
  step: number;
  /** Wires that are cut and symbols that are pressed: they take no second touch. */
  spent: number[];
  /** Where the switches stand: true is up. */
  switches: boolean[];
};

export type Move =
  | { kind: 'cut'; wire: number }
  | { kind: 'press'; key: number }
  | { kind: 'touch' }
  | { kind: 'flip'; at: number }
  | { kind: 'confirm' };

export type Game = {
  manual: Manual;
  level: BombLevel;
  puzzles: Puzzle[];
  progress: Progress[];
  /** When the clock reaches zero, in milliseconds since 1970. */
  endsAt: number;
  mistakes: number;
  outcome: 'playing' | 'defused' | 'boom';
  /** On the clock when it was over. */
  secondsLeft: number;
  calmUntil: number;
  /** Until then touches are not judged. */
  restUntil: number;
};

const count = (length: number) => Array.from({ length }, (_, index) => index);
const distinct = (from: number, many: number, roll: Roll) =>
  shuffled(count(from), roll).slice(0, many);

/** The kinds that make people laugh aloud: every bomb has one. */
const loud: readonly BombKind[] = ['symbols', 'words'];

function puzzleOf(kind: BombKind, manual: Manual, roll: Roll): Puzzle {
  if (kind === 'wires') return { kind, colors: randomWires(roll) };
  if (kind === 'symbols') return { kind, symbols: distinct(SYMBOLS, KEYS, roll) };
  if (kind === 'knocks') {
    return { kind, knocks: [1 + Math.floor(roll() * KNOCKS), 1 + Math.floor(roll() * KNOCKS)] };
  }
  if (kind === 'face') return { kind, faces: distinct(FACES, 2, roll) };
  if (kind === 'words') {
    const rounds = distinct(soundWords.length, 2, roll).map((shown) => {
      const press = manual.words[shown] ?? 0;
      const others = shuffled(
        count(soundWords.length).filter((word) => word !== press && word !== shown),
        roll,
      ).slice(0, KEYS - 2);
      // The word on the display is one of the buttons: the easy mistake.
      return { shown, keys: shuffled([press, shown, ...others], roll) };
    });
    return { kind, rounds };
  }
  const lamps = count(LAMPS).map(() => roll() < 0.5);
  const target = switchesFor(manual, lamps);
  let start = target;
  while (start.every((up, at) => up === target[at]))
    start = count(SWITCHES).map(() => roll() < 0.5);
  return { kind, lamps, start };
}

const lampBits = (lamps: readonly boolean[]) =>
  lamps.reduce((bits, lit, lamp) => bits | (lit ? 1 << lamp : 0), 0);
const switchesFor = (manual: Manual, lamps: readonly boolean[]): boolean[] =>
  manual.switches[lampBits(lamps)] ?? [];

/** A bomb for this level: its puzzles are of different kinds, in an order of their own. */
export function makeBomb(manual: Manual, level: BombLevel, roll: Roll): Puzzle[] {
  const kinds = shuffled(bombKinds, roll).slice(0, levels[level].puzzles);
  if (!kinds.some((kind) => loud.includes(kind))) kinds[kinds.length - 1] = pick(loud, roll);
  return shuffled(kinds, roll).map((kind) => puzzleOf(kind, manual, roll));
}

export function startGame(manual: Manual, level: BombLevel, now: number, roll: Roll): Game {
  const puzzles = makeBomb(manual, level, roll);
  return {
    manual,
    level,
    puzzles,
    progress: puzzles.map((puzzle) => ({
      solved: false,
      step: 0,
      spent: [],
      switches: puzzle.kind === 'switches' ? puzzle.start : [],
    })),
    endsAt: now + levels[level].seconds * 1000,
    mistakes: 0,
    outcome: 'playing',
    secondsLeft: levels[level].seconds,
    calmUntil: 0,
    restUntil: 0,
  };
}

/** What the clock shows: whole seconds, rounded up, so zero is the end. */
export const secondsLeft = (game: Game, now: number): number =>
  game.outcome === 'playing'
    ? Math.max(0, Math.ceil((game.endsAt - now) / 1000))
    : game.secondsLeft;

/** "4:07". */
export const clockText = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** The right answer of a puzzle, as the manual gives it. */
export type Answer =
  | { kind: 'wires'; wire: number; rule: number }
  /** The buttons in the order to press them, and the numbers they have in the manual. */
  | { kind: 'symbols'; order: number[]; numbers: number[] }
  | { kind: 'knocks'; key: number }
  | { kind: 'face'; digits: number[] }
  | { kind: 'words'; keys: number[] }
  | { kind: 'switches'; switches: boolean[] };

export function answerOf(manual: Manual, puzzle: Puzzle): Answer {
  if (puzzle.kind === 'wires') {
    const rule = manual.wires.findIndex(({ test }) => wireTestHolds(test, puzzle.colors));
    const cut = manual.wires[rule]?.cut;
    return { kind: 'wires', rule, wire: cut ? wireCutAt(cut, puzzle.colors) : -1 };
  }
  if (puzzle.kind === 'symbols') {
    const numberOf = (key: number) => manual.symbols[puzzle.symbols[key] ?? 0] ?? 0;
    const order = count(puzzle.symbols.length).sort((a, b) => numberOf(a) - numberOf(b));
    return { kind: 'symbols', order, numbers: order.map(numberOf) };
  }
  if (puzzle.kind === 'knocks') {
    const [row, column] = puzzle.knocks;
    return { kind: 'knocks', key: manual.knocks[row - 1]?.[column - 1] ?? 0 };
  }
  if (puzzle.kind === 'face') {
    return { kind: 'face', digits: puzzle.faces.map((face) => manual.faces[face] ?? 0) };
  }
  if (puzzle.kind === 'words') {
    return {
      kind: 'words',
      keys: puzzle.rounds.map(({ shown, keys }) => keys.indexOf(manual.words[shown] ?? -1)),
    };
  }
  return { kind: 'switches', switches: switchesFor(manual, puzzle.lamps) };
}

/** Right touches a puzzle takes. */
export function stepsOf(puzzle: Puzzle): number {
  if (puzzle.kind === 'symbols') return puzzle.symbols.length;
  if (puzzle.kind === 'face') return puzzle.faces.length;
  if (puzzle.kind === 'words') return puzzle.rounds.length;
  return 1;
}

type Verdict = 'right' | 'wrong' | 'nothing';

/** What a move is worth; `digits` are the last digits the clock showed while the finger came down. */
function judge(
  answer: Answer,
  { step, spent, switches }: Progress,
  move: Move,
  digits: readonly number[],
): Verdict {
  if (answer.kind === 'wires' && move.kind === 'cut') {
    if (spent.includes(move.wire)) return 'nothing';
    return move.wire === answer.wire ? 'right' : 'wrong';
  }
  if (answer.kind === 'symbols' && move.kind === 'press') {
    if (spent.includes(move.key)) return 'nothing';
    return move.key === answer.order[step] ? 'right' : 'wrong';
  }
  if (answer.kind === 'knocks' && move.kind === 'press') {
    return move.key === answer.key ? 'right' : 'wrong';
  }
  if (answer.kind === 'face' && move.kind === 'touch') {
    return digits.includes(answer.digits[step] ?? -1) ? 'right' : 'wrong';
  }
  if (answer.kind === 'words' && move.kind === 'press') {
    return move.key === answer.keys[step] ? 'right' : 'wrong';
  }
  if (answer.kind === 'switches' && move.kind === 'confirm') {
    return answer.switches.every((up, at) => up === switches[at]) ? 'right' : 'wrong';
  }
  return 'nothing';
}

const over = (game: Game, outcome: Game['outcome'], now: number): Game => ({
  ...game,
  outcome,
  secondsLeft: Math.max(0, Math.ceil((game.endsAt - now) / 1000)),
});

/** The clock alone: at zero the bomb goes off. The same game comes back when nothing changed. */
export function tick(game: Game, now: number): Game {
  return game.outcome === 'playing' && now >= game.endsAt ? over(game, 'boom', now) : game;
}

/** One touch on puzzle `at`. A mistake costs a life, and on the hard bomb time too. */
export function play(before: Game, at: number, move: Move, now: number): Game {
  const game = tick(before, now);
  const puzzle = game.puzzles[at];
  const progress = game.progress[at];
  if (game.outcome !== 'playing' || !puzzle || !progress || progress.solved) return game;
  const put = (next: Progress) => game.progress.map((one, index) => (index === at ? next : one));

  if (move.kind === 'flip') {
    if (puzzle.kind !== 'switches' || move.at < 0 || move.at >= SWITCHES) return game;
    const switches = progress.switches.map((up, index) => (index === move.at ? !up : up));
    return { ...game, progress: put({ ...progress, switches }) };
  }
  if (now < game.restUntil) return game;
  const digits = [now, now - GRACE].map((then) => secondsLeft(game, then) % 10);
  const verdict = judge(answerOf(game.manual, puzzle), progress, move, digits);
  if (verdict === 'nothing') return game;

  const touched = move.kind === 'cut' ? move.wire : move.kind === 'press' ? move.key : null;
  const marks = puzzle.kind === 'wires' || puzzle.kind === 'symbols';
  const spent = marks && touched !== null ? [...progress.spent, touched] : progress.spent;
  if (verdict === 'wrong') {
    const mistakes = game.mistakes + 1;
    // A wire stays cut; a wrong symbol can be pressed again when its turn comes.
    const kept = puzzle.kind === 'wires' ? spent : progress.spent;
    const next: Game = {
      ...game,
      mistakes,
      restUntil: now + REST,
      endsAt: game.endsAt - levels[game.level].penalty * 1000,
      progress: put({ ...progress, spent: kept }),
    };
    return mistakes >= MISTAKES ? over(next, 'boom', now) : tick(next, now);
  }
  const step = progress.step + 1;
  const solved = step >= stepsOf(puzzle);
  const next: Game = {
    ...game,
    progress: put({ ...progress, step, spent, solved }),
    calmUntil: solved ? now + CALM : game.calmUntil,
    restUntil: now + REST,
  };
  return next.progress.every((one) => one.solved) ? over(next, 'defused', now) : next;
}

/** How the bomb feels: it shows on its face. */
export type Mood = 'calm' | 'tense' | 'scared' | 'gone';
/** From here on the clock is short. */
export const HURRY = 30;

export function moodOf(game: Game, now: number): Mood {
  if (game.outcome === 'boom') return 'gone';
  if (game.outcome === 'defused' || now < game.calmUntil) return 'calm';
  return secondsLeft(game, now) <= HURRY || game.mistakes === MISTAKES - 1 ? 'scared' : 'tense';
}

/**
 * Which tick of the clock this is, counted down: a light tap in the hand whenever it changes. Once a
 * second, twice in the last half minute, three times in the last ten seconds, and never faster.
 */
export function tickAt(leftMs: number): number {
  const left = Math.max(0, leftMs);
  const fast = Math.min(left, 10_000);
  const quick = Math.min(Math.max(left - 10_000, 0), (HURRY - 10) * 1000);
  const slow = Math.max(left - HURRY * 1000, 0);
  return Math.ceil((fast * 3) / 1000) + Math.ceil(quick / 500) + Math.ceil(slow / 1000);
}

/** Between two knocks of a group, and between the groups. */
export const KNOCK = { apart: 350, pause: 1000 } as const;

/** When each knock comes, in milliseconds from the first, and when the last is over. */
export function knockTimes([first, second]: readonly [number, number]): {
  at: number[];
  end: number;
} {
  const start = (first - 1) * KNOCK.apart + KNOCK.pause;
  const at = [
    ...count(first).map((knock) => knock * KNOCK.apart),
    ...count(second).map((knock) => start + knock * KNOCK.apart),
  ];
  return { at, end: (at.at(-1) ?? 0) + KNOCK.apart };
}

const numbered = (which: readonly boolean[]) =>
  which.flatMap((on, index) => (on ? [String(index + 1)] : []));

/** What the lamps are like, as someone would say it. */
export function lampsText(lamps: readonly boolean[]): string {
  const lit = numbered(lamps);
  if (lit.length === 0) return 'NE SVETLI NIJEDNA';
  if (lit.length === lamps.length) return 'SVETLE SVE';
  return lit.length === 1 ? `SVETLI ${lit[0]}` : `SVETLE ${lit.join(' I ')}`;
}

/** The right answer in the manual's words, for the argument after the bang. */
export function answerLines(manual: Manual, puzzle: Puzzle): string[] {
  const answer = answerOf(manual, puzzle);
  if (puzzle.kind === 'wires' && answer.kind === 'wires') {
    const rule = manual.wires[answer.rule];
    if (!rule) return [];
    return [
      `PRAVILO ${answer.rule + 1}: ${wireTestText(rule.test)}`,
      `${wireCutText(rule.cut)}: ŽICA ${answer.wire + 1}.`,
    ];
  }
  if (answer.kind === 'symbols') return [`REDOM: ${answer.numbers.join(', ')}.`];
  if (puzzle.kind === 'knocks' && answer.kind === 'knocks') {
    const [row, column] = puzzle.knocks;
    return [
      `KUCA ${row}, PA ${column}: RED ${row}, KOLONA ${column}.`,
      `${knockWords[answer.key]}.`,
    ];
  }
  if (answer.kind === 'face') return [`NA ${answer.digits.join(', PA NA ')}.`];
  if (puzzle.kind === 'words') {
    return puzzle.rounds.map(
      ({ shown }) => `PIŠE ${soundWords[shown]}: ${soundWords[manual.words[shown] ?? 0]}.`,
    );
  }
  if (puzzle.kind === 'switches' && answer.kind === 'switches') {
    return [
      `${lampsText(puzzle.lamps)}:`,
      `${answer.switches.map((up) => (up ? 'GORE' : 'DOLE')).join(', ')}.`,
    ];
  }
  return [];
}

/** What was left when it went off: the best part of the evening. */
export function unsolved(
  game: Game,
): { at: number; puzzle: Puzzle; name: string; lines: string[] }[] {
  return game.puzzles.flatMap((puzzle, at) =>
    game.progress[at]?.solved
      ? []
      : [{ at, puzzle, name: kindNames[puzzle.kind], lines: answerLines(game.manual, puzzle) }],
  );
}
