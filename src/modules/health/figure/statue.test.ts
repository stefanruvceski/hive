import { strFromU8, unzipSync } from 'fflate';

import type { InkData } from './ink';
import { modelFile } from './model-file';
import { type Solid, volumeOf } from './solid';
import { type PartName, Sculptor, type Statue, type StatuePlan } from './statue';
import type { BodyData, Move, Tracks } from './types';
import body from '../../../../assets/figure/body.json';
import ink from '../../../../assets/figure/ink.json';
import baked from '../exercises/moves.json';

const data = body as unknown as BodyData;
const sculptor = new Sculptor(data, ink as InkData);
const moves = baked as unknown as Record<string, { move: Move; tracks: Tracks }>;

function carve(id: string, more: Partial<StatuePlan> = {}): Statue {
  const moving = moves[id];
  if (!moving) throw new Error(`no ${id}`);
  const plan = { kg: 24, moment: 'end', tall: 120, lines: ['24 kg', '12 Nov 2026'] } as const;
  return sculptor.carve({ ...moving, ...plan, ...more });
}
const solidsOf = ({ parts }: Statue, name: PartName): Solid[] =>
  parts.find((part) => part.name === name)?.solids ?? [];
/** From where to where a part goes, along one direction. */
function span(statue: Statue, name: PartName, axis: 0 | 1 | 2) {
  const values = solidsOf(statue, name).flatMap(({ points }) =>
    Array.from(points).filter((_, i) => i % 3 === axis),
  );
  return values.reduce((a, b) => [Math.min(a[0], b), Math.max(a[1], b)] as [number, number], [
    Infinity,
    -Infinity,
  ] as [number, number]);
}
/** How many sides of triangles have no neighbour: a printer needs none. */
function open({ faces }: Solid): number {
  const sides = new Map<number, number>();
  const count = 1_000_000;
  for (let i = 0; i < faces.length; i += 3) {
    for (let k = 0; k < 3; k += 1) {
      const a = faces[i + k] ?? 0;
      const b = faces[i + ((k + 1) % 3)] ?? 0;
      const back = sides.get(b * count + a) ?? 0;
      if (back > 0) sides.set(b * count + a, back - 1);
      else sides.set(a * count + b, (sides.get(a * count + b) ?? 0) + 1);
    }
  }
  return [...sides.values()].reduce((sum, left) => sum + left, 0);
}

it.each([
  ['kb-goblet-squat', ['Figure', 'Hair', 'Shorts', 'Weight', 'Base', 'Letters']],
  ['bar-pull-up', ['Figure', 'Hair', 'Shorts', 'Bench', 'Base', 'Letters']],
  ['bw-push-up', ['Figure', 'Hair', 'Shorts', 'Base', 'Letters']],
])('makes %s of closed parts that stand on the base', (id, names) => {
  const statue = carve(id);
  expect(statue.parts.map(({ name }) => name)).toEqual(names);
  for (const { solids } of statue.parts) {
    for (const solid of solids) {
      expect(open(solid)).toBe(0);
      expect(volumeOf(solid)).toBeGreaterThan(0);
    }
  }
  const [floor, top] = span(statue, 'Base', 2);
  expect(floor).toBe(0);
  // The feet go into the base a little, and a bar stands on posts that do.
  const [lowest] = span(statue, id === 'bar-pull-up' ? 'Bench' : 'Figure', 2);
  expect(lowest).toBeLessThan(top);
  expect(lowest).toBeGreaterThan(top - 1);
  // The letters are on the front, and no wider than the base.
  expect(span(statue, 'Letters', 1)[0]).toBeLessThan(span(statue, 'Base', 1)[0]);
  expect(span(statue, 'Letters', 0)[1]).toBeLessThan(span(statue, 'Base', 0)[1]);
});

it('sits down on the base with the shorts, when they are all that touches it', () => {
  const statue = carve('kb-russian-twist', { moment: 'start' });
  const [, top] = span(statue, 'Base', 2);
  const [lowest] = span(statue, 'Shorts', 2);
  expect(lowest).toBeLessThan(top);
  expect(lowest).toBeGreaterThan(top - 1);
});

it('is as tall as asked, and the bell is as large as its weight', () => {
  const tall = (statue: Statue) => span(statue, 'Hair', 2)[1] - span(statue, 'Base', 2)[1];
  const swing = carve('kb-swing');
  expect(tall(swing)).toBeGreaterThan(115);
  expect(tall(swing)).toBeLessThan(123);
  expect(tall(carve('kb-swing', { tall: 90 })) / tall(swing)).toBeCloseTo(0.75, 1);
  const wide = (kg: number) => {
    const [from, to] = span(carve('kb-swing', { kg }), 'Weight', 0);
    return to - from;
  };
  expect(wide(32) / wide(16)).toBeCloseTo(Math.cbrt(2), 1);
  // The start of a swing is low, its end is not.
  expect(tall(carve('kb-swing', { moment: 'start' }))).toBeLessThan(tall(swing) - 20);
});

it('turns someone who lies along the base to the side, and leaves out empty lines', () => {
  const { size } = carve('bw-push-up');
  expect(size.wide).toBeGreaterThan(size.deep * 1.5);
  const [, high] = span(carve('kb-swing', { lines: ['24 kg', ''] }), 'Base', 2);
  expect(high).toBeLessThan(span(carve('kb-swing'), 'Base', 2)[1] - 4);
  expect(carve('kb-swing', { lines: ['', ' '] }).parts.map(({ name }) => name)).not.toContain(
    'Letters',
  );
});

it('writes one file with the parts by name, the same every time', () => {
  const { parts } = carve('kb-goblet-squat');
  const file = modelFile('Goblet <squat> 24 kg', parts);
  const files = unzipSync(file);
  expect(Object.keys(files)).toEqual(['[Content_Types].xml', '_rels/.rels', '3D/3dmodel.model']);
  const model = strFromU8(files['3D/3dmodel.model'] ?? new Uint8Array());
  expect(model).toContain('unit="millimeter"');
  expect([...model.matchAll(/<object [^>]*name="([^"]*)"/g)].map(([, name]) => name)).toEqual([
    ...parts.map(({ name }) => name),
    'Goblet &lt;squat&gt; 24 kg',
  ]);
  expect(model.match(/<component /g)).toHaveLength(parts.length);
  const triangles = parts.flatMap(({ solids }) => solids).reduce((sum, { faces }) => sum + faces.length / 3, 0); // prettier-ignore
  expect(model.match(/<triangle /g)).toHaveLength(triangles);
  expect(model).not.toContain('NaN');
  expect(modelFile('Goblet <squat> 24 kg', parts)).toEqual(file);
});
