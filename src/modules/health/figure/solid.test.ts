import {
  CylinderGeometry,
  TubeGeometry,
  CatmullRomCurve3,
  Vector3,
  type BufferGeometry,
} from 'three';

import { layLetters } from '@/utils/letters';

import { between, closed, joined, raised, type Solid, volumeOf } from './solid';

const solidOf = (geometry: BufferGeometry): Solid => ({
  points: geometry.getAttribute('position').array,
  faces: geometry.getIndex()?.array ?? [],
});
/** Sides that do not meet the same side of exactly one other triangle, the other way round. */
function openSides({ faces }: Solid): number {
  const sides = new Set<string>();
  let wrong = 0;
  for (let i = 0; i < faces.length; i += 3) {
    for (let k = 0; k < 3; k += 1) {
      const side = `${faces[i + k]} ${faces[i + ((k + 1) % 3)]}`;
      if (sides.has(side)) wrong += 1;
      sides.add(side);
    }
  }
  for (const side of sides) if (!sides.has(side.split(' ').reverse().join(' '))) wrong += 1;
  return wrong;
}

it('joins the seams of a mesh and puts lids on its openings', () => {
  const tube = new TubeGeometry(
    new CatmullRomCurve3([new Vector3(), new Vector3(0, 10, 0)]),
    4,
    1,
    24,
  );
  expect(openSides(solidOf(tube))).toBeGreaterThan(0);
  const shut = closed(solidOf(tube));
  expect(openSides(shut)).toBe(0);
  // A bar 10 long and 2 thick, as good as round.
  expect(volumeOf(shut)).toBeGreaterThan(Math.PI * 10 * 0.95);
  expect(volumeOf(shut)).toBeLessThan(Math.PI * 10);
});

it('turns a shape that is inside out', () => {
  const bar = solidOf(new CylinderGeometry(1, 1, 2, 12));
  const inside = { ...bar, faces: Array.from(bar.faces).reverse() };
  expect(volumeOf(closed(inside))).toBeCloseTo(volumeOf(closed(bar)));
  expect(volumeOf(closed(inside))).toBeGreaterThan(0);
});

it('builds a block, and letters that stand out of it', () => {
  const square = (half: number, z: number) =>
    [[-half, -half, z], [half, -half, z], [half, half, z], [-half, half, z]] as [number, number, number][]; // prettier-ignore
  const block = between([square(5, 0), square(5, 8), square(4, 9)]);
  expect(openSides(block)).toBe(0);
  expect(volumeOf(block)).toBeCloseTo(800 + (100 + 64 + 80) / 3);

  const { loops } = layLetters('80 KG', 6);
  const letters = raised(loops, { x: 1, z: 2, back: 0.5, front: -0.8 });
  // Every letter is one shape, with its holes.
  expect(letters).toHaveLength(4);
  for (const letter of letters) {
    expect(openSides(letter)).toBe(0);
    expect(volumeOf(letter)).toBeGreaterThan(0);
  }
  const { points, faces } = joined(letters);
  expect(Math.max(...faces)).toBe(points.length / 3 - 1);
  const across = points.filter((_, i) => i % 3 === 1);
  expect([Math.min(...across), Math.max(...across)]).toEqual([-0.8, 0.5]);
});
