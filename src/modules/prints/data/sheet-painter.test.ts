// What is told to OpenGL. How it looks is checked in a browser and on a phone, not here.
import { CAPTION, createSheetPainter, type PaintTarget } from './sheet-painter';
import { layoutOf } from '../domain/arrange';
import { visibleOf } from '../domain/papers';
import { newPhoto, newSheet, type Sheet } from '../domain/sheet';

/** Remembers every uniform at each drawing step. */
function fakeGl() {
  const uniforms: Record<string, number[]> = {};
  const drawn: Record<string, number[]>[] = [];
  const set =
    (take: (...args: never[]) => number[]) =>
    (name: string, ...args: never[]) => {
      uniforms[name] = take(...args);
    };
  const numbers = set((...values) => values);
  const matrix = set((_: never, values: Float32Array) => Array.from(values));
  const known: Record<string, unknown> = {
    getUniformLocation: (_: unknown, name: string) => name,
    uniform1f: numbers,
    uniform2f: numbers,
    uniform3f: numbers,
    uniform1i: numbers,
    uniformMatrix3fv: matrix,
    drawArrays: () => drawn.push({ ...uniforms }),
    getShaderParameter: () => true,
    getProgramParameter: () => true,
    createShader: () => ({}),
    createProgram: () => ({}),
    createTexture: () => ({}),
  };
  const gl = new Proxy(known, { get: (all, name: string) => all[name] ?? (() => undefined) });
  return { gl: gl as unknown as WebGL2RenderingContext, drawn };
}

const wide = { width: 4000, height: 3000 };
const source = { localUri: 'file:///a.jpg', ...wide };

function painted(sheet: Sheet, target: PaintTarget, plain = false) {
  const { gl, drawn } = fakeGl();
  const painter = createSheetPainter(gl);
  for (const { id } of sheet.photos) painter.load(id, source);
  if (sheet.caption) painter.load(CAPTION, source);
  painter.paint(sheet, layoutOf(sheet), target, plain);
  return drawn;
}

/** Where a point of the page lands, from the left and the top (0..1). */
function landing(drawn: Record<string, number[]>[], x: number, y: number) {
  const m = drawn[0]?.uToClip ?? [];
  const at = (i: number) => m[i] ?? NaN;
  const clip = {
    x: at(0) * x + at(3) * y + at(6),
    y: at(1) * x + at(4) * y + at(7),
  };
  return [(clip.x + 1) / 2, (1 - clip.y) / 2].map((value) => Number(value.toFixed(6)) + 0);
}

const sheet = newSheet([newPhoto('a', wide)], 'postcard');
const upright = { ...sheet, sideways: false };

describe('createSheetPainter', () => {
  it('shows on screen exactly what stays on the paper', () => {
    const area = visibleOf(layoutOf(upright).page);
    const drawn = painted(upright, { kind: 'paper', width: 300, height: 450 });

    expect(landing(drawn, area.x, area.y)).toEqual([0, 0]);
    expect(landing(drawn, area.x + area.width, area.y + area.height)).toEqual([1, 1]);
  });

  it('sends the whole page, and turns a sideways one clockwise', () => {
    const { page } = layoutOf(upright);
    const straight = painted(upright, { kind: 'print', width: page.width, height: page.height });
    expect(landing(straight, 0, 0)).toEqual([0, 0]);
    expect(landing(straight, page.width, page.height)).toEqual([1, 1]);

    const lying = layoutOf(sheet).page;
    const turned = painted(sheet, { kind: 'print', width: lying.height, height: lying.width });
    expect(sheet.sideways).toBe(true);
    // The top left corner comes out at the top right, the top right one at the bottom right.
    expect(landing(turned, 0, 0)).toEqual([1, 0]);
    expect(landing(turned, lying.width, 0)).toEqual([1, 1]);
  });

  it('gives each photo its look, and none while the original is shown', () => {
    const edited: Sheet = {
      ...upright,
      photos: upright.photos.map((photo) => ({
        ...photo,
        look: { ...photo.look, brightness: 50, filter: 'mono' },
      })),
    };
    const target = { kind: 'paper', width: 300, height: 450 } as const;

    expect(painted(edited, target)[0]).toMatchObject({ uBrightness: [0.5] });
    expect(painted(edited, target)[0]?.uFilter?.[1]).not.toBe(0);
    expect(painted(edited, target, true)[0]).toMatchObject({
      uBrightness: [0],
      uFilter: [1, 0, 0, 0, 1, 0, 0, 0, 1],
    });
  });

  it('draws the cut lines and the caption over the photos', () => {
    const id: Sheet = {
      ...upright,
      arrangement: { kind: 'id', size: '35x45', photo: 'a' },
      caption: { text: 'Hi', size: 0.1, ink: 'black', place: 'top' },
    };
    const { slots, cuts } = layoutOf(id);
    const drawn = painted(id, { kind: 'paper', width: 300, height: 450 });

    expect(drawn).toHaveLength(slots.length + cuts.length + 1);
    expect(drawn.map(({ uHasPhoto }) => uHasPhoto?.[0])).toEqual([
      ...slots.map(() => 1),
      ...cuts.map(() => 0),
      2,
    ]);
  });
});
