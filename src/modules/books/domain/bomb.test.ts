import {
  answerLines,
  answerOf,
  type BombLevel,
  bombLevels,
  clockText,
  type Game,
  HURRY,
  KNOCK,
  knockTimes,
  lampsText,
  levels,
  makeBomb,
  MISTAKES,
  moodOf,
  type Move,
  play,
  type Puzzle,
  REST,
  secondsLeft,
  startGame,
  stepsOf,
  tick,
  tickAt,
  unsolved,
} from './bomb';
import {
  bombKinds,
  colorWords,
  diceOf,
  type Manual,
  manualOf,
  type Sheet,
  sheetsOf,
  soundWords,
  type WireColor,
  wireColors,
} from './bomb-manual';

const START = 1_000_000;
const manual = manualOf(47);

/** A game whose bomb is these puzzles. */
function gameOf(puzzles: Puzzle[], level: BombLevel = 'easy', rules: Manual = manual): Game {
  const game = startGame(rules, level, START, diceOf(1));
  return {
    ...game,
    puzzles,
    progress: puzzles.map((puzzle) => ({
      solved: false,
      step: 0,
      spent: [],
      switches: puzzle.kind === 'switches' ? puzzle.start : [],
    })),
  };
}

/** The next moment after `after` at which the clock ends in this digit, and did so a while already. */
const whenClockEndsIn = (game: Game, digit: number, after = START): number => {
  let seconds = Math.floor((game.endsAt - after) / 1000) - 2;
  while (seconds % 10 !== digit) seconds -= 1;
  return game.endsAt - seconds * 1000 + 500;
};

// ---- What the people with the manual do: they know the printed pages and nothing else. ----

type Page<K extends Sheet['kind']> = Extract<Sheet, { kind: K }>;
const pageOf = <K extends Sheet['kind']>(sheets: readonly Sheet[], kind: K): Page<K> =>
  sheets.find((sheet): sheet is Page<K> => sheet.kind === kind) as Page<K>;

const colorOf = (word: string): WireColor =>
  wireColors.find((color) => Object.values(colorWords[color]).includes(word)) as WireColor;

function holds(ask: string, wires: readonly WireColor[]): boolean {
  const [, word = ''] = /(\S+)\?$/.exec(ask) ?? [];
  const same = wires.filter((color) => color === colorOf(word)).length;
  if (ask === 'NIŠTA OD TOGA?') return true;
  if (ask.startsWith('TAČNO ')) return wires.length === Number(ask.split(' ')[1]);
  if (ask.startsWith('IMA ')) return same > 0;
  if (ask.startsWith('GORNJA JE ')) return wires[0] === colorOf(word);
  if (ask.startsWith('DONJA JE ')) return wires.at(-1) === colorOf(word);
  if (ask.startsWith('BAR DVE ')) return same >= 2;
  throw new Error(`A question nobody understands: ${ask}`);
}

function wireToCut(cut: string, wires: readonly WireColor[]): number {
  const [, which = '', word] = cut.split(' ');
  if (word) {
    const color = colorOf(word);
    return which === 'GORNJU' ? wires.indexOf(color) : wires.lastIndexOf(color);
  }
  const at = { GORNJU: 0, DRUGU: 1, TREĆU: 2, DONJU: wires.length - 1 }[which];
  if (at === undefined) throw new Error(`An order nobody understands: ${cut}`);
  return at;
}

/** The touches that solve a puzzle, read off the pages; for a face, the digits to wait for. */
function readManual(sheets: readonly Sheet[], puzzle: Puzzle): (Move | { digit: number })[] {
  if (puzzle.kind === 'wires') {
    const rule = pageOf(sheets, 'wires').rules.find(({ ask }) => holds(ask, puzzle.colors));
    return [{ kind: 'cut', wire: wireToCut(rule?.cut ?? '', puzzle.colors) }];
  }
  if (puzzle.kind === 'symbols') {
    const { cells } = pageOf(sheets, 'symbols');
    const numberOf = (symbol: number) => cells.find((cell) => cell.symbol === symbol)?.number ?? 0;
    return puzzle.symbols
      .map((symbol, key) => ({ key, number: numberOf(symbol) }))
      .sort((a, b) => a.number - b.number)
      .map(({ key }) => ({ kind: 'press', key }));
  }
  if (puzzle.kind === 'knocks') {
    const word = pageOf(sheets, 'knocks').rows[puzzle.knocks[0] - 1]?.[puzzle.knocks[1] - 1];
    return [{ kind: 'press', key: ['BUĆ', 'ZVEK', 'TRES', 'PUF'].indexOf(word ?? '') }];
  }
  if (puzzle.kind === 'face') {
    const { cells } = pageOf(sheets, 'face');
    return puzzle.faces.map((face) => ({
      digit: cells.find((cell) => cell.face === face)?.digit ?? -1,
    }));
  }
  if (puzzle.kind === 'words') {
    const { pairs } = pageOf(sheets, 'words');
    return puzzle.rounds.map(({ shown, keys }) => {
      const press = pairs.find((pair) => pair.shown === soundWords[shown])?.press;
      return { kind: 'press', key: keys.findIndex((key) => soundWords[key] === press) };
    });
  }
  const row = pageOf(sheets, 'switches').rows.find(({ lamps }) =>
    lamps.every((lit, lamp) => lit === puzzle.lamps[lamp]),
  );
  const flips = puzzle.start.flatMap((up, at): Move[] =>
    up === row?.switches[at] ? [] : [{ kind: 'flip', at }],
  );
  return [...flips, { kind: 'confirm' }];
}

/** Everything a hand could do to a puzzle now, each with the moment it is done. */
function everyTouch(
  game: Game,
  at: number,
  now: number,
): { move: Move; now: number; setUp?: Move[] }[] {
  const puzzle = game.puzzles[at] as Puzzle;
  const spent = game.progress[at]?.spent ?? [];
  const free = (length: number) =>
    Array.from({ length }, (_, index) => index).filter((index) => !spent.includes(index));
  if (puzzle.kind === 'wires') {
    return free(puzzle.colors.length).map((wire) => ({ move: { kind: 'cut', wire }, now }));
  }
  if (puzzle.kind === 'symbols') {
    return free(puzzle.symbols.length).map((key) => ({ move: { kind: 'press', key }, now }));
  }
  if (puzzle.kind === 'knocks' || puzzle.kind === 'words') {
    return [0, 1, 2, 3].map((key) => ({ move: { kind: 'press', key }, now }));
  }
  if (puzzle.kind === 'face') {
    return Array.from({ length: 10 }, (_, digit) => ({
      move: { kind: 'touch' },
      now: whenClockEndsIn(game, digit, now),
    }));
  }
  // Every way the four switches can stand, then GOTOVO.
  return Array.from({ length: 16 }, (_, bits) => ({
    move: { kind: 'confirm' },
    now,
    setUp: (game.progress[at]?.switches ?? []).flatMap((up, index): Move[] =>
      up === ((bits & (1 << index)) !== 0) ? [] : [{ kind: 'flip', at: index }],
    ),
  }));
}

describe('a bomb and its manual', () => {
  it('has exactly one right touch at every step, and the printed pages say which', () => {
    let bombs = 0;
    const seen = new Set<string>();
    for (let number = 1; number <= 120; number += 1) {
      const rules = manualOf(number);
      const sheets = sheetsOf(rules);
      const roll = diceOf(number * 7 + 1);
      for (let round = 0; round < 6; round += 1) {
        let game = startGame(rules, 'hard', START, roll);
        bombs += 1;
        // Every touch a second after the one before.
        let clock = START;
        game.puzzles.forEach((puzzle, at) => {
          seen.add(puzzle.kind);
          for (const step of readManual(sheets, puzzle)) {
            clock += 1000;
            if ('kind' in step && step.kind === 'flip') {
              game = play(game, at, step, clock);
              continue;
            }
            // Of everything the hand could do now, one touch is right and the rest are mistakes.
            const results = everyTouch(game, at, clock).map(({ move, now, setUp = [] }) => {
              const ready = setUp.reduce((so, flip) => play(so, at, flip, now), game);
              const after = play(ready, at, move, now);
              return after.mistakes - game.mistakes;
            });
            expect(results.filter((mistakes) => mistakes === 0)).toHaveLength(1);
            expect(results.filter((mistakes) => mistakes === 1)).toHaveLength(results.length - 1);

            const before = game;
            if ('digit' in step) {
              clock = whenClockEndsIn(game, step.digit, clock);
              game = play(game, at, { kind: 'touch' }, clock);
            } else {
              game = play(game, at, step, clock);
            }
            expect(game.mistakes).toBe(0);
            expect(game.progress[at]?.step).toBe((before.progress[at]?.step ?? 0) + 1);
          }
          expect(game.progress[at]?.solved).toBe(true);
          expect(game.progress[at]?.step).toBe(stepsOf(puzzle));
        });
        expect(game.outcome).toBe('defused');
      }
    }
    expect(bombs).toBe(720);
    expect(seen.size).toBe(bombKinds.length);
  });
});

describe('makeBomb', () => {
  it.each(bombLevels)('on %s has as many puzzles as the level, all of different kinds', (level) => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 60; seed += 1) {
      const puzzles = makeBomb(manual, level, diceOf(seed));
      expect(puzzles).toHaveLength(levels[level].puzzles);
      const own = puzzles.map(({ kind }) => kind);
      expect(new Set(own).size).toBe(own.length);
      // One to laugh at, always.
      expect(own.some((kind) => kind === 'symbols' || kind === 'words')).toBe(true);
      own.forEach((kind) => kinds.add(kind));
    }
    expect(kinds.size).toBe(bombKinds.length);
  });

  it('has 3, 4 and 5 puzzles', () => {
    expect(bombLevels.map((level) => levels[level].puzzles)).toEqual([3, 4, 5]);
  });

  it('is another bomb every time', () => {
    const bombs = new Set(
      Array.from({ length: 40 }, (_, seed) =>
        JSON.stringify(makeBomb(manual, 'hard', diceOf(seed))),
      ),
    );
    expect(bombs.size).toBe(40);
  });

  it('fills its puzzles so that they can be played', () => {
    const all = Array.from({ length: 80 }, (_, seed) => makeBomb(manual, 'hard', diceOf(seed + 1)));
    const of = <K extends Puzzle['kind']>(kind: K) =>
      all.flat().filter((puzzle): puzzle is Extract<Puzzle, { kind: K }> => puzzle.kind === kind);
    for (const { symbols } of of('symbols')) expect(new Set(symbols).size).toBe(4);
    for (const { faces } of of('face')) expect(new Set(faces).size).toBe(2);
    for (const { knocks: groups } of of('knocks')) {
      expect(groups.every((count) => count >= 1 && count <= 3)).toBe(true);
    }
    for (const { rounds } of of('words')) {
      expect(rounds).toHaveLength(2);
      for (const { shown, keys } of rounds) {
        expect(new Set(keys).size).toBe(4);
        // The right word is there, and so is the one on the display.
        expect(keys).toContain(manual.words[shown]);
        expect(keys).toContain(shown);
      }
    }
    for (const puzzle of of('switches')) {
      expect(answerOf(manual, puzzle)).not.toEqual({ kind: 'switches', switches: puzzle.start });
    }
    expect(of('wires').length).toBeGreaterThan(10);
  });
});

const wires: Puzzle = { kind: 'wires', colors: ['red', 'blue', 'green', 'green'] };
const knocks: Puzzle = { kind: 'knocks', knocks: [2, 3] };
const rightCut = () => {
  const answer = answerOf(manual, wires);
  return answer.kind === 'wires' ? answer.wire : -1;
};
const wrongCut = () => (rightCut() + 1) % 4;

describe('play', () => {
  it('solves a puzzle with the right touch and defuses the bomb with the last one', () => {
    const game = gameOf([wires, knocks]);
    const one = play(game, 0, { kind: 'cut', wire: rightCut() }, START + 5000);
    expect(one).toMatchObject({ outcome: 'playing', mistakes: 0 });
    expect(one.progress[0]).toMatchObject({ solved: true, spent: [rightCut()] });
    expect(moodOf(one, START + 6000)).toBe('calm');
    expect(moodOf(one, START + 20_000)).toBe('tense');
    // A solved puzzle takes no more touches.
    expect(play(one, 0, { kind: 'cut', wire: wrongCut() }, START + 6000)).toBe(one);

    const answer = answerOf(manual, knocks);
    const key = answer.kind === 'knocks' ? answer.key : -1;
    const done = play(one, 1, { kind: 'press', key }, START + 61_500);
    expect(done).toMatchObject({ outcome: 'defused', secondsLeft: 239 });
    expect(secondsLeft(done, START + 999_000)).toBe(239);
    expect(moodOf(done, START + 999_000)).toBe('calm');
    expect(play(done, 1, { kind: 'press', key: 0 }, START + 70_000)).toBe(done);
    expect(unsolved(done)).toEqual([]);
  });

  it('counts a mistake, keeps a cut wire cut, and goes off at the third', () => {
    const game = gameOf([wires, knocks]);
    const wrong = wrongCut();
    const one = play(game, 0, { kind: 'cut', wire: wrong }, START + 1000);
    expect(one).toMatchObject({ mistakes: 1, outcome: 'playing', endsAt: game.endsAt });
    expect(one.progress[0]).toMatchObject({ solved: false, spent: [wrong] });
    // A cut wire can not be cut again, and the answer is what it was.
    expect(play(one, 0, { kind: 'cut', wire: wrong }, START + 2000)).toBe(one);
    const answer = answerOf(manual, knocks);
    const miss = ((answer.kind === 'knocks' ? answer.key : 0) + 1) % 4;
    const two = play(one, 1, { kind: 'press', key: miss }, START + 3000);
    expect(two.mistakes).toBe(2);
    expect(moodOf(two, START + 3000)).toBe('scared');
    const three = play(two, 1, { kind: 'press', key: miss }, START + 4000);
    expect(three).toMatchObject({ mistakes: MISTAKES, outcome: 'boom', secondsLeft: 296 });
    expect(moodOf(three, START + 4000)).toBe('gone');
    expect(unsolved(three).map(({ name }) => name)).toEqual(['ŽICE', 'KUCANJE']);
    expect(play(three, 0, { kind: 'cut', wire: rightCut() }, START + 5000)).toBe(three);
  });

  it('takes time as well on the hard bomb', () => {
    const game = gameOf([wires, knocks], 'hard');
    const one = play(game, 0, { kind: 'cut', wire: wrongCut() }, START + 1000);
    expect(one.endsAt).toBe(game.endsAt - levels.hard.penalty * 1000);
    expect(secondsLeft(one, START + 1000)).toBe(levels.hard.seconds - 1 - levels.hard.penalty);
    // With less left than a mistake costs, the mistake is the end.
    const late = play(game, 0, { kind: 'cut', wire: wrongCut() }, game.endsAt - 5000);
    expect(late).toMatchObject({ outcome: 'boom', mistakes: 1, secondsLeft: 0 });
  });

  it('goes off at zero, by the clock alone or with a touch that came too late', () => {
    const game = gameOf([wires]);
    expect(tick(game, game.endsAt - 1)).toBe(game);
    expect(secondsLeft(game, game.endsAt - 1)).toBe(1);
    expect(tick(game, game.endsAt)).toMatchObject({ outcome: 'boom', secondsLeft: 0 });
    // The phone was locked for an hour: the time went on.
    expect(tick(game, game.endsAt + 3_600_000)).toMatchObject({ outcome: 'boom', secondsLeft: 0 });
    const late = play(game, 0, { kind: 'cut', wire: rightCut() }, game.endsAt + 10);
    expect(late.outcome).toBe('boom');
    expect(late.progress[0]?.solved).toBe(false);
    expect(tick(late, game.endsAt + 20)).toBe(late);
  });

  it('presses the symbols from the smallest number, and a wrong one waits for its turn', () => {
    const puzzle: Puzzle = { kind: 'symbols', symbols: [0, 5, 7, 11] };
    const answer = answerOf(manual, puzzle);
    const order = answer.kind === 'symbols' ? answer.order : [];
    expect(answer.kind === 'symbols' && answer.numbers).toEqual(
      [...order].map((key) => manual.symbols[puzzle.symbols[key] ?? 0]),
    );
    let game = gameOf([puzzle]);
    game = play(game, 0, { kind: 'press', key: order[1] ?? 0 }, START + 1000);
    expect(game).toMatchObject({ mistakes: 1 });
    expect(game.progress[0]).toMatchObject({ step: 0, spent: [] });
    order.forEach((key, step) => {
      game = play(game, 0, { kind: 'press', key }, START + 2000 + step * 1000);
    });
    expect(game).toMatchObject({ outcome: 'defused', mistakes: 1 });
    expect(game.progress[0]?.spent).toEqual(order);
  });

  it('takes a touch on the face for the digit the clock shows, or showed a blink ago', () => {
    const puzzle: Puzzle = { kind: 'face', faces: [0, 3] };
    const answer = answerOf(manual, puzzle);
    const [first = 0, second = 0] = answer.kind === 'face' ? answer.digits : [];
    expect(first).not.toBe(second);
    const game = gameOf([puzzle]);
    const touch: Move = { kind: 'touch' };
    const onTime = whenClockEndsIn(game, first);
    expect(play(game, 0, touch, onTime).progress[0]?.step).toBe(1);
    // The digit turned 200 ms ago; the finger was already on its way.
    expect(play(game, 0, touch, onTime + 700).progress[0]?.step).toBe(1);
    expect(play(game, 0, touch, onTime + 900).mistakes).toBe(1);
    expect(play(game, 0, touch, onTime - 600).mistakes).toBe(1);
    const next = play(game, 0, touch, onTime);
    expect(next.outcome).toBe('playing');
    // The same digit is wrong for the second face.
    expect(play(next, 0, touch, onTime + 400).mistakes).toBe(1);
    expect(play(next, 0, touch, whenClockEndsIn(next, second, onTime)).outcome).toBe('defused');
  });

  it('judges the switches only at GOTOVO', () => {
    const puzzle: Puzzle = {
      kind: 'switches',
      lamps: [true, false, true],
      start: [false, false, false, false],
    };
    const answer = answerOf(manual, puzzle);
    const target = answer.kind === 'switches' ? answer.switches : [];
    let game = gameOf([puzzle, wires]);
    const early = target.every((up) => !up) ? game : play(game, 0, { kind: 'confirm' }, START);
    expect(early.mistakes).toBe(target.every((up) => !up) ? 0 : 1);
    target.forEach((up, at) => {
      if (up) game = play(game, 0, { kind: 'flip', at }, START + 1000);
    });
    expect(game).toMatchObject({ mistakes: 0 });
    expect(game.progress[0]?.switches).toEqual(target);
    // A switch that is not there, and a touch that is not for this puzzle, do nothing.
    expect(play(game, 0, { kind: 'flip', at: 9 }, START + 1000)).toBe(game);
    expect(play(game, 0, { kind: 'touch' }, START + 1000)).toBe(game);
    expect(play(game, 1, { kind: 'flip', at: 0 }, START + 1000)).toBe(game);
    expect(play(game, 7, { kind: 'confirm' }, START + 1000)).toBe(game);
    game = play(game, 0, { kind: 'confirm' }, START + 2000);
    expect(game.progress[0]?.solved).toBe(true);
  });
});

describe('a finger that bounces', () => {
  it('is not judged twice: the bomb rests for a blink after a touch that counted', () => {
    const rounds = [
      { shown: 1, keys: [0, 1, 2, manual.words[1] ?? 0] },
      {
        shown: 5,
        keys: [manual.words[5] ?? 0, 5, 2, 3].map((key, at) =>
          at === 2 && key === manual.words[5] ? 4 : key,
        ),
      },
    ];
    const game = gameOf([{ kind: 'words', rounds }, wires]);
    const one = play(game, 0, { kind: 'press', key: 3 }, START + 1000);
    expect(one.progress[0]?.step).toBe(1);
    // The same key again at once would be wrong for the second word: it is not counted.
    expect(play(one, 0, { kind: 'press', key: 3 }, START + 1000 + REST - 1)).toBe(one);
    expect(play(one, 0, { kind: 'press', key: 3 }, START + 1000 + REST).mistakes).toBe(1);
    // Nor a second touch right after a mistake.
    const wrong = play(game, 1, { kind: 'cut', wire: wrongCut() }, START + 1000);
    expect(play(wrong, 0, { kind: 'press', key: 0 }, START + 1100)).toBe(wrong);
  });
});

describe('the clock', () => {
  it('shows minutes and seconds', () => {
    expect(clockText(300)).toBe('5:00');
    expect(clockText(67)).toBe('1:07');
    expect(clockText(0)).toBe('0:00');
  });

  it('ticks once a second, then twice, then three times, and never faster', () => {
    const ticks = (from: number, to: number) => tickAt(from * 1000) - tickAt(to * 1000);
    expect(ticks(100, 90)).toBe(10);
    expect(ticks(HURRY, 20)).toBe(20);
    expect(ticks(10, 0)).toBe(30);
    expect(tickAt(0)).toBe(0);
    expect(tickAt(-500)).toBe(0);
    // Every step of a tenth of a second brings at most one tick.
    for (let left = 60_000; left > 0; left -= 100) {
      const passed = tickAt(left) - tickAt(left - 100);
      expect(passed === 0 || passed === 1).toBe(true);
    }
  });

  it('gets scared in the last half minute', () => {
    const game = gameOf([wires]);
    expect(moodOf(game, START)).toBe('tense');
    expect(moodOf(game, game.endsAt - HURRY * 1000)).toBe('scared');
  });
});

describe('the knocks', () => {
  it('come in two groups with a pause between, slow enough to count', () => {
    expect(knockTimes([2, 3])).toEqual({
      at: [0, 350, 1350, 1700, 2050],
      end: 2400,
    });
    expect(knockTimes([1, 1]).at).toEqual([0, 1000]);
    // Never more than three a second, also for the eye.
    expect(KNOCK.apart).toBeGreaterThanOrEqual(334);
    expect(KNOCK.pause).toBeGreaterThan(KNOCK.apart * 2);
  });
});

describe('answerLines', () => {
  it('says the right answer in the words of the manual', () => {
    const rule = manual.wires.findIndex(
      (_, at) => at === (answerOf(manual, wires) as never)['rule'],
    );
    const [first, second] = answerLines(manual, wires);
    expect(first).toMatch(new RegExp(`^PRAVILO ${rule + 1}: .+\\?$`));
    expect(second).toBe(
      `${sheetsOf(manual).flatMap((sheet) => (sheet.kind === 'wires' ? sheet.rules : []))[rule]?.cut}: ŽICA ${rightCut() + 1}.`,
    );
    const word = sheetsOf(manual).flatMap((sheet) =>
      sheet.kind === 'knocks' ? sheet.rows : [],
    )[1]?.[2];
    expect(answerLines(manual, knocks)).toEqual(['KUCA 2, PA 3: RED 2, KOLONA 3.', `${word}.`]);
    expect(answerLines(manual, { kind: 'symbols', symbols: [0, 1, 2, 3] })[0]).toMatch(
      /^REDOM: \d+, \d+, \d+, \d+\.$/,
    );
    expect(answerLines(manual, { kind: 'face', faces: [0, 1] })).toEqual([
      `NA ${manual.faces[0]}, PA NA ${manual.faces[1]}.`,
    ]);
    const rounds = [
      { shown: 1, keys: [0, 1, 2, manual.words[1] ?? 0] },
      { shown: 5, keys: [0, 1, 2, manual.words[5] ?? 0] },
    ];
    expect(answerLines(manual, { kind: 'words', rounds })).toEqual([
      `PIŠE KOZA: ${soundWords[manual.words[1] ?? 0]}.`,
      `PIŠE KAŠA: ${soundWords[manual.words[5] ?? 0]}.`,
    ]);
    const lines = answerLines(manual, {
      kind: 'switches',
      lamps: [true, false, true],
      start: [false, false, false, false],
    });
    expect(lines[0]).toBe('SVETLE 1 I 3:');
    expect(lines[1]).toMatch(/^((GORE|DOLE)(, |\.$)){4}/);
  });

  it('says which lamps are lit', () => {
    expect(lampsText([false, false, false])).toBe('NE SVETLI NIJEDNA');
    expect(lampsText([false, true, false])).toBe('SVETLI 2');
    expect(lampsText([true, true, false])).toBe('SVETLE 1 I 2');
    expect(lampsText([true, true, true])).toBe('SVETLE SVE');
  });
});
