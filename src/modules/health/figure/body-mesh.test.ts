import { rounded, rounding } from './body-mesh';

it('rounds a shape without tearing it: shared edges get one shared point', () => {
  // Two triangles over one edge, bent like a roof; the first two points hang on different bones.
  const slope = Math.SQRT1_2;
  const shape = rounded({
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0.5, 0, 1, 0.5, 0, -1]),
    normals: new Float32Array([-slope, slope, 0, slope, slope, 0, 0, 1, 0, 0, 1, 0]),
    uvs: new Float32Array([0, 0, 1, 0, 0.5, 1, 0.5, 0.25]),
    bones: new Uint8Array([3, 0, 0, 0, 5, 3, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0]),
    weights: new Float32Array([1, 0, 0, 0, 0.75, 0.25, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
    faces: new Uint16Array([0, 1, 2, 1, 0, 3]),
  });
  // Four corners and five edges, not six.
  expect(shape.positions).toHaveLength(9 * 3);
  expect(shape.faces).toHaveLength(8 * 3);
  expect(Math.max(...shape.faces)).toBe(8);
  // The middle of the bent edge stands out, halfway along, facing up.
  expect(shape.positions[4 * 3]).toBeCloseTo(0.5);
  expect(shape.positions[4 * 3 + 1]).toBeGreaterThan(0.1);
  expect([...shape.normals.slice(12, 15)]).toEqual([0, 1, 0]);
  // It follows both bones: three had 1 and 0.25, five had 0.75.
  expect([...shape.bones.slice(16, 18)]).toEqual([3, 5]);
  expect([...shape.weights.slice(16, 18)]).toEqual([0.625, 0.375]);
});

it('rounds a big shape in pieces, so that the screen can move in between', () => {
  const corners = 90;
  const flat = (size: number) => new Float32Array(corners * size).fill(0.5);
  const work = rounding({
    positions: Float32Array.from({ length: corners * 3 }, (_, i) => Math.sin(i)),
    normals: flat(3),
    uvs: flat(2),
    bones: new Uint8Array(corners * 4),
    weights: flat(4),
    faces: Uint16Array.from({ length: 3000 * 3 }, (_, i) => (i * 7 + (i % 3)) % corners),
  });
  let pauses = 0;
  while (!work.next().done) pauses++;
  expect(pauses).toBeGreaterThanOrEqual(3);
});
