import { manualOf, type Sheet, sheetsOf } from './bomb-manual';
import { drawBombPage, drawShape, EDGE, PAGE } from './bomb-pages';
import {
  arrowDrawing,
  blotPath,
  bombDrawing,
  burstCore,
  burstDrawing,
  type Drawing,
  drawn,
  faceDrawing,
  faceName,
  knockDrawing,
  lampDrawing,
  SHAPE,
  sparkDrawing,
  symbolDrawing,
  symbolName,
} from './bomb-shapes';

const symbols = Array.from({ length: 12 }, (_, symbol) => symbol);
const faces = Array.from({ length: 6 }, (_, face) => face);
const moods = ['calm', 'tense', 'scared', 'gone'] as const;

describe('the drawings', () => {
  const all: Drawing[] = [
    ...symbols.map(symbolDrawing),
    ...faces.map(faceDrawing),
    ...moods.map(bombDrawing),
    sparkDrawing,
    burstDrawing,
    burstCore,
    lampDrawing(true),
    lampDrawing(false),
    arrowDrawing(true),
    arrowDrawing(false),
    ...[1, 2, 3].map(knockDrawing),
  ];

  it('are as many as the manual has numbers for, each with a name', () => {
    expect(drawn).toEqual({ symbols: true, faces: true });
    expect(new Set(symbols.map(symbolName)).size).toBe(12);
    expect(new Set(faces.map(faceName)).size).toBe(6);
    expect(symbolDrawing(99)).toEqual([]);
    expect(faceName(99)).toBe('');
  });

  it('stay inside their box', () => {
    for (const drawing of all) {
      expect(drawing.length).toBeGreaterThan(0);
      for (const { loop } of drawing) {
        expect(loop.length % 2).toBe(0);
        expect(Math.min(...loop)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...loop)).toBeLessThanOrEqual(SHAPE);
      }
    }
  });

  it('look different from one another, also small on grey paper', () => {
    const inks = [...symbols.map(symbolDrawing), ...faces.map(faceDrawing)].map((drawing) => {
      const { grey } = drawShape(drawing, 60);
      expect(new Set(grey).has(0)).toBe(true);
      return grey;
    });
    for (let a = 0; a < inks.length; a += 1) {
      for (let b = a + 1; b < inks.length; b += 1) {
        const apart = (inks[a] as Uint8Array).filter(
          (tone, at) => tone !== (inks[b] as Uint8Array)[at],
        ).length;
        // At least a fortieth of the picture, and for most much more.
        expect(apart).toBeGreaterThan(90);
      }
    }
    expect(drawShape(arrowDrawing(true), 40).grey).not.toEqual(
      drawShape(arrowDrawing(false), 40).grey,
    );
    expect(drawShape(lampDrawing(true), 40).grey).not.toEqual(
      drawShape(lampDrawing(false), 40).grey,
    );
  });

  it('give the phone the same outline as a path', () => {
    expect(blotPath({ ink: true, loop: [0, 0, 10.26, 0, 10, 5.5] })).toBe('M0 0L10.3 0L10 5.5Z');
  });
});

describe('drawBombPage', () => {
  const pagesOf = (number: number) =>
    sheetsOf(manualOf(number)).map((sheet) => ({ sheet, page: drawBombPage(sheet) }));
  const manuals = [47, 812].map(pagesOf);
  const every = manuals.flat();
  const at = ({ grey }: { grey: Uint8Array }, x: number, y: number) => grey[y * PAGE.width + x];
  const dark = ({ grey }: { grey: Uint8Array }) =>
    grey.filter((tone) => tone === 0).length / grey.length;
  const named = (kind: Sheet['kind'], book = 0) =>
    (manuals[book] ?? []).find(({ sheet }) => sheet.kind === kind)?.page ??
    drawBombPage({ kind: 'end' });

  it('draws ten pages in the shape that fills the reader, in its four greys', () => {
    expect(manuals[0]).toHaveLength(10);
    for (const { page } of every) {
      expect(page).toMatchObject(PAGE);
      expect(page.grey).toHaveLength(PAGE.width * PAGE.height);
      expect([0, 85, 170, 255]).toEqual(expect.arrayContaining([...new Set(page.grey)]));
    }
  });

  it('keeps everything on the page, away from its edge', () => {
    const border = EDGE - 4;
    const offEdge = every.flatMap(({ sheet, page }) => {
      const paper = sheet.kind === 'end' ? 0 : 255;
      const isOff = page.grey.some((tone, index) => {
        const x = index % PAGE.width;
        const y = Math.floor(index / PAGE.width);
        const inside =
          x >= border && x < PAGE.width - border && y >= border && y < PAGE.height - border;
        return !inside && tone !== paper;
      });
      return isOff ? [sheet.kind] : [];
    });
    expect(offEdge).toEqual([]);
  });

  it("writes large enough to be read at arm's length", () => {
    for (const { sheet, page } of every) {
      // 22 pixels are 2.4 mm on the reader: the smallest line of any page.
      expect({ kind: sheet.kind, smallest: page.smallest >= 22 }).toEqual({
        kind: sheet.kind,
        smallest: true,
      });
      expect(dark(page)).toBeGreaterThan(0.08);
    }
  });

  it('names each puzzle page in a black band, with its number in a window', () => {
    for (const kind of ['wires', 'symbols', 'knocks', 'face', 'words', 'switches'] as const) {
      const page = named(kind);
      expect(at(page, 16, 20)).toBe(0);
      expect(at(page, 300, 16)).toBe(0);
      // The window of the number is white.
      expect(at(page, PAGE.width - EDGE - 62, 24)).toBe(255);
    }
  });

  it('draws another page for another manual where the rules are, and the same one elsewhere', () => {
    for (const kind of [
      'wires',
      'symbols',
      'knocks',
      'face',
      'words',
      'switches',
      'cover',
    ] as const) {
      expect(named(kind).grey).not.toEqual(named(kind, 1).grey);
    }
    for (const kind of ['how', 'index', 'end'] as const) {
      expect(named(kind).grey).toEqual(named(kind, 1).grey);
    }
  }, 20_000);

  it('ends white on black, so nobody takes the last page for a rule', () => {
    expect(dark(named('end'))).toBeGreaterThan(0.6);
    expect(dark(named('how'))).toBeLessThan(0.5);
  });
});
