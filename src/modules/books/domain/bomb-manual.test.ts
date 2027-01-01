import { drawable } from '@/utils/letters';

import {
  bombKinds,
  colorWords,
  diceOf,
  FACES,
  kindNames,
  knockWords,
  manualNumber,
  manualOf,
  MANUALS,
  randomManual,
  randomWires,
  type Sheet,
  sheetsOf,
  soundWords,
  SYMBOLS,
  wireColors,
  wireCutAt,
  wireRuleShares,
  WIRES,
  wireTestHolds,
  wireTestText,
} from './bomb-manual';

const numbers = Array.from({ length: 200 }, (_, index) => index + 1);
const sorted = (list: readonly number[]) => [...list].sort((a, b) => a - b);

describe('manualOf', () => {
  it('is the same manual for the same number, and another one for another', () => {
    expect(manualOf(47)).toEqual(manualOf(47));
    const all = new Set(
      numbers.map((number) => JSON.stringify({ ...manualOf(number), number: 0 })),
    );
    expect(all.size).toBe(numbers.length);
    const wires = new Set(numbers.map((number) => JSON.stringify(manualOf(number).wires)));
    expect(wires.size).toBeGreaterThan(numbers.length * 0.9);
  });

  it.each([MANUALS.min, 47, 500, MANUALS.max])('manual %d has rules for everything', (number) => {
    const manual = manualOf(number);
    expect(sorted(manual.symbols)).toEqual(Array.from({ length: SYMBOLS }, (_, at) => at + 1));
    expect(manual.knocks.map((row) => row.length)).toEqual([3, 3, 3]);
    expect(new Set(manual.knocks.flat())).toEqual(new Set(knockWords.map((_, at) => at)));
    expect(manual.faces).toHaveLength(FACES);
    expect(new Set(manual.faces).size).toBe(FACES);
    expect(manual.faces.every((digit) => digit >= 0 && digit <= 9)).toBe(true);
    expect(manual.words).toHaveLength(soundWords.length);
    manual.words.forEach((press, shown) => {
      expect(press).not.toBe(shown);
      expect(soundWords[press]).toBeDefined();
    });
    expect(manual.switches).toHaveLength(8);
    expect(new Set(manual.switches.map((row) => row.join())).size).toBe(8);
    expect(manual.switches.every((row) => row.length === 4)).toBe(true);
  });

  it('asks four different questions about the wires and then takes what is left', () => {
    for (const number of numbers) {
      const { wires } = manualOf(number);
      expect(wires).toHaveLength(5);
      expect(wires.at(-1)?.test).toEqual({ kind: 'else' });
      expect(new Set(wires.map(({ test }) => wireTestText(test))).size).toBe(5);
      // No rule is there for nothing: each is the first to hold for some bombs.
      const shares = wireRuleShares(wires, diceOf(number + 5000));
      expect(Math.min(...shares)).toBeGreaterThan(0.01);
      expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1);
    }
  });

  it('never tells to cut a wire the bomb does not have', () => {
    for (const number of numbers) {
      const { wires } = manualOf(number);
      const roll = diceOf(number);
      for (let bomb = 0; bomb < 60; bomb += 1) {
        const colors = randomWires(roll);
        expect(colors.length).toBeGreaterThanOrEqual(WIRES.min);
        expect(colors.length).toBeLessThanOrEqual(WIRES.max);
        const rule = wires.find(({ test }) => wireTestHolds(test, colors));
        const at = rule ? wireCutAt(rule.cut, colors) : -1;
        expect(at).toBeGreaterThanOrEqual(0);
        expect(at).toBeLessThan(colors.length);
      }
    }
  });
});

describe('the numbers of manuals', () => {
  it('reads what was typed at the table', () => {
    expect(manualNumber('47')).toBe(47);
    expect(manualNumber(' 7 ')).toBe(7);
    expect(manualNumber('999')).toBe(999);
    expect(manualNumber('0')).toBeNull();
    expect(manualNumber('1000')).toBeNull();
    expect(manualNumber('4a')).toBeNull();
    expect(manualNumber('')).toBeNull();
  });

  it('draws a number a manual can have', () => {
    expect(randomManual(() => 0)).toBe(MANUALS.min);
    expect(randomManual(() => 0.999999)).toBe(MANUALS.max);
  });
});

describe('sheetsOf', () => {
  const sheets = sheetsOf(manualOf(47));
  const paged = sheets.flatMap((sheet, at) => ('page' in sheet ? [{ sheet, at }] : []));

  it('has a cover, how to play, an index, a page a puzzle, and an end', () => {
    expect(sheets.map(({ kind }) => kind)).toEqual(['cover', 'how', 'index', ...bombKinds, 'end']);
    expect(sheets[0]).toEqual({ kind: 'cover', number: 47 });
  });

  it('says in the index which page is which', () => {
    // A page says its own number, and that is where it is in the book.
    for (const { sheet, at } of paged) expect(sheet.page).toBe(at + 1);
    const index = sheets.find((sheet) => sheet.kind === 'index');
    expect(index?.kind === 'index' ? index.rows : []).toEqual(
      paged.map(({ sheet }) => ({ name: kindNames[sheet.kind as never], page: sheet.page })),
    );
  });

  it('prints only what the letters can draw', () => {
    const printed = (sheet: Sheet): string[] => {
      if (sheet.kind === 'wires') return sheet.rules.flatMap(({ ask, cut }) => [ask, cut]);
      if (sheet.kind === 'knocks') return sheet.rows.flat();
      if (sheet.kind === 'words') return sheet.pairs.flatMap(({ shown, press }) => [shown, press]);
      if (sheet.kind === 'index') return sheet.rows.map(({ name }) => name);
      return [];
    };
    const texts = numbers.flatMap((number) => sheetsOf(manualOf(number)).flatMap(printed));
    const colors = wireColors.flatMap((color) => Object.values(colorWords[color]));
    for (const text of new Set([...texts, ...colors])) {
      expect(drawable(text)).toBe(text);
      // Read aloud in a hurry: short.
      expect(text.length).toBeLessThanOrEqual(18);
    }
  });
});
