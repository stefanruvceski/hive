// Closed shapes for a 3D printer: joins the points of a mesh that are in the same place and closes what is
// open. Pure; tested in solid.test.ts.
import { ShapeUtils, Vector2 } from 'three';

import type { Outlines } from '@/utils/letters';

/** Corners as x, y, z, and three of them for each triangle, counterclockwise from outside. */
export type Solid = { points: ArrayLike<number>; faces: ArrayLike<number> };

/** Points closer than this are one, in the units of the mesh. */
const SAME = 1e5;

/** For each point, the first one in the same place. */
export function firstOf(points: ArrayLike<number>): Uint32Array {
  const first = new Uint32Array(points.length / 3);
  const known = new Map<string, number>();
  for (let i = 0; i < first.length; i += 1) {
    const place = [0, 1, 2].map((axis) => Math.round((points[i * 3 + axis] ?? 0) * SAME)).join();
    const before = known.get(place);
    if (before === undefined) known.set(place, i);
    first[i] = before ?? i;
  }
  return first;
}

/**
 * The same shape without seams and holes, and right side out: a printer fills what is inside, so there has
 * to be one. Each opening gets a lid.
 */
export function closed({ points, faces }: Solid, first = firstOf(points)): Solid {
  const corners: number[] = Array.from(points);
  const kept: number[] = [];
  // Sides that one triangle has and its neighbour does not, by where they start.
  const open = new Map<number, Set<number>>();
  const side = (from: number, to: number) => {
    const back = open.get(to);
    if (back?.delete(from)) return;
    const on = open.get(from);
    if (on) on.add(to);
    else open.set(from, new Set([to]));
  };
  for (let i = 0; i < faces.length; i += 3) {
    const [a = 0, b = 0, c = 0] = [0, 1, 2].map((k) => first[faces[i + k] ?? 0]);
    if (a === b || b === c || c === a) continue;
    kept.push(a, b, c);
    side(a, b);
    side(b, c);
    side(c, a);
  }
  for (const [start, ways] of open) {
    while (ways.size > 0) {
      const ring = [start];
      for (let here = start; ;) {
        const next: number | undefined = open.get(here)?.values().next().value;
        if (next === undefined) break;
        open.get(here)?.delete(next);
        if (next === start) break;
        ring.push(next);
        here = next;
      }
      const lid = corners.length / 3;
      for (const axis of [0, 1, 2]) {
        corners.push(ring.reduce((sum, i) => sum + (corners[i * 3 + axis] ?? 0), 0) / ring.length);
      }
      ring.forEach((from, k) => kept.push(ring[(k + 1) % ring.length] ?? 0, from, lid));
    }
  }
  const solid = { points: corners, faces: kept };
  return volumeOf(solid) < 0 ? turnedOut(solid) : solid;
}

const turnedOut = ({ points, faces }: Solid): Solid => ({
  points,
  faces: Array.from(faces, (_, i) => faces[i % 3 === 0 ? i : i % 3 === 1 ? i + 1 : i - 1] ?? 0),
});

/** What is inside, in the units of the points; below zero when it is inside out. */
export function volumeOf({ points, faces }: Solid): number {
  let sum = 0;
  const at = (face: number, axis: number) => points[(faces[face] ?? 0) * 3 + axis] ?? 0;
  for (let i = 0; i < faces.length; i += 3) {
    const [ax, ay, az] = [at(i, 0), at(i, 1), at(i, 2)];
    const [bx, by, bz] = [at(i + 1, 0), at(i + 1, 1), at(i + 1, 2)];
    const [cx, cy, cz] = [at(i + 2, 0), at(i + 2, 1), at(i + 2, 2)];
    sum += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return sum / 6;
}

/** A shape between rings of as many points each, every ring above the one before, with a flat end. */
export function between(rings: readonly (readonly (readonly [number, number, number])[])[]): Solid {
  const size = rings[0]?.length ?? 0;
  const faces: number[] = [];
  for (let k = 2; k < size; k += 1) faces.push(0, k, k - 1);
  const top = (rings.length - 1) * size;
  for (let k = 2; k < size; k += 1) faces.push(top, top + k - 1, top + k);
  for (let r = 0; r + 1 < rings.length; r += 1) {
    for (let k = 0; k < size; k += 1) {
      const [a, b] = [r * size + k, r * size + ((k + 1) % size)];
      faces.push(a, b, b + size, a, b + size, a + size);
    }
  }
  return { points: rings.flat(2), faces };
}

/**
 * Letters that stand out of a wall: `loops` are drawn on it, x to the right and the second number up, and
 * go from `back` to `front` along −y.
 */
export function raised(
  loops: Outlines,
  { x, z, back, front }: { x: number; z: number; back: number; front: number },
): Solid[] {
  const drawn = loops.map((loop) =>
    Array.from(
      { length: loop.length / 2 },
      (_, i) => new Vector2(x + (loop[i * 2] ?? 0), z + (loop[i * 2 + 1] ?? 0)),
    ),
  );
  const outer = drawn.filter((loop) => ShapeUtils.area(loop) > 0);
  const holes = drawn.filter((loop) => ShapeUtils.area(loop) < 0);
  return outer.map((line) => {
    const inside = holes.filter((hole) => hole[0] && isInside(hole[0], line));
    const rings = [line, ...inside];
    const all = rings.flat();
    const count = all.length;
    const points = [front, back].flatMap((y) => all.flatMap((point) => [point.x, y, point.y]));
    const faces: number[] = [];
    for (const [a = 0, b = 0, c = 0] of ShapeUtils.triangulateShape(line, inside)) {
      faces.push(a, b, c, a + count, c + count, b + count);
    }
    let from = 0;
    for (const ring of rings) {
      ring.forEach((_, k) => {
        const a = from + k;
        const b = from + ((k + 1) % ring.length);
        faces.push(a, a + count, b + count, a, b + count, b);
      });
      from += ring.length;
    }
    return closed({ points, faces });
  });
}

function isInside({ x, y }: Vector2, line: readonly Vector2[]): boolean {
  let inside = false;
  line.forEach((a, i) => {
    const b = line[(i + 1) % line.length] ?? a;
    if (a.y <= y !== b.y <= y && x < a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)) {
      inside = !inside;
    }
  });
  return inside;
}

/** Several shapes as one, without the points no triangle uses. Shapes may go into each other. */
export function joined(solids: readonly Solid[]): { points: number[]; faces: number[] } {
  const points: number[] = [];
  const faces: number[] = [];
  for (const solid of solids) {
    const places = new Map<number, number>();
    for (const at of Array.from(solid.faces)) {
      let place = places.get(at);
      if (place === undefined) {
        place = points.length / 3;
        places.set(at, place);
        for (const axis of [0, 1, 2]) points.push(solid.points[at * 3 + axis] ?? 0);
      }
      faces.push(place);
    }
  }
  return { points, faces };
}
