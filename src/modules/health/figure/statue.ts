// The figure as a small statue for a 3D printer: one moment of an exercise with its weight, on a base with
// two lines of text. Millimetres, z up, the front toward −y. Pure; tested in statue.test.ts.
import { type Group, type Mesh, SphereGeometry, Vector3 } from 'three';

import { drawable, layLetters } from '@/utils/letters';

import { bytesOf, type Shape, unpack } from './body-mesh';
import { endsOf } from './ends';
import { Garment } from './garment';
import { GearShelf, meshesOf, prop } from './gear';
import type { InkData } from './ink';
import { DEG } from './math';
import { Reel, type ShownPose } from './reel';
import { Rig } from './rig';
import { placeBody } from './skin';
import { between, closed, firstOf, raised, type Solid } from './solid';
import type { BodyData, Move, Prop, Tracks } from './types';

export type StatuePlan = {
  move: Move;
  tracks: Tracks;
  kg: number;
  /** Where the repetition starts, or where it ends. */
  moment: 'start' | 'end';
  /** How tall the figure is when it stands. */
  tall: number;
  /** On the front of the base, the first one large; an empty one leaves no gap. */
  lines: readonly [string, string];
};

/** Each can be printed in its own color. */
export const partNames = [
  'Figure',
  'Hair',
  'Shorts',
  'Weight',
  'Bench',
  'Base',
  'Letters',
] as const;
export type PartName = (typeof partNames)[number];
export type Part = { name: PartName; solids: Solid[] };

export type Statue = { parts: Part[]; size: { wide: number; deep: number; high: number } };

/** Metres, of the body as it stands. */
const BODY_HEIGHT = 1.79;
/** How dark hair is in the body's picture. */
const DARK = 105;
/** From the waist to above the knee (metres, of the body as it stands). */
const shorts = { low: 0.7, high: 1.0, arm: 0.25, out: 0.013, tight: 14 } as const;
const hair = { low: 1.66, out: 0.008, tight: 2 } as const;
/** What is this close to the floor stands on the base (metres). */
const LOW = 0.12;
const FLOOR = 0.02;
const GROWN = 0.014;

// Millimetres of the print from here on.
/** The feet go into the base, so that they hold. */
const SINK = 0.4;
const MARGIN = 5;
const LEAST_DEEP = 24;
const EDGE = 1.2;
const LETTERS_OUT = 0.8;
const LETTERS_IN = 0.5;
const GAP = 2.6;
/** Capitals as a share of the figure's height, and never so small that a 0.4 mm nozzle loses them. */
const LARGE = { share: 0.072, least: 6.5 };
const SMALL = { share: 0.04, least: 4 };
/** What a bar hangs on, so a figure on it does not float. */
const POST = 2.2;
/** From the end of the bar (metres). */
const POST_IN = 0.02;
const ROUND = 24;

export const MOST_LETTERS = 16;

/** How light each part is in a drawing of the statue, and whether its sides are flat. */
const looks: Record<PartName, { tone: number; sharp: boolean }> = {
  Figure: { tone: 200, sharp: false },
  Hair: { tone: 60, sharp: false },
  Shorts: { tone: 70, sharp: false },
  Weight: { tone: 90, sharp: false },
  Bench: { tone: 120, sharp: true },
  Base: { tone: 110, sharp: true },
  Letters: { tone: 255, sharp: true },
};

/** The statue for `InkStage.model`. */
export const drawn = ({ parts }: Statue) =>
  parts.flatMap(({ name, solids }) => solids.map((solid) => ({ solid, ...looks[name] })));

export class Sculptor {
  private readonly shape: Shape;
  /** Points of the body in the same place: a seam would tear open when it is raised. */
  private readonly first: Uint32Array;
  private readonly shorts: Garment;
  private readonly hair: Garment;
  private readonly rig: Rig;
  private readonly gear = new GearShelf();
  private readonly eye: SphereGeometry;
  private readonly eyeAt: readonly Vector3[];

  constructor(
    private readonly data: BodyData,
    { tones }: Pick<InkData, 'tones'>,
  ) {
    this.shape = unpack(data);
    this.first = firstOf(this.shape.positions);
    const { low, high, arm, out, tight } = shorts;
    this.shorts = new Garment(data, this.shape, this.first, {
      covers: (x, y) => y > low && y < high && Math.abs(x) < arm,
      ends: [low, high],
      hangs: true,
      out,
      tight,
    });
    const dark = bytesOf(tones);
    this.hair = new Garment(data, this.shape, this.first, {
      ...hair,
      covers: (_x, y, _z, point) => y > hair.low && (dark[point] ?? 255) < DARK,
    });
    this.rig = new Rig(data);
    this.eye = new SphereGeometry((data.joints['eyeRL']?.[0] ?? 0.016) * 0.95, 12, 8);
    const head = new Vector3(...(data.joints['head'] ?? [0, 0, 0]));
    this.eyeAt = ['eyeL', 'eyeR'].map((name) =>
      new Vector3(...(data.joints[name] ?? [0, 0, 0])).sub(head),
    );
  }

  carve({ move, tracks, kg, moment, tall, lines }: StatuePlan): Statue {
    const reel = new Reel(this.rig, move, tracks, kg);
    const ends = endsOf(reel, move);
    const pose = reel.at((moment === 'start' ? ends[0] : ends.at(-1)) ?? 0);
    const room = this.room(pose, move);
    const things = room.flatMap(({ solids }) => solids);
    const scale = tall / BODY_HEIGHT;
    const bars = (move.props ?? []).filter(({ kind }) => kind === 'bar');

    // Someone who lies along the base turns a side to the front.
    const low = footprint(things, bars);
    const isLong = low.back - low.front > 1.5 * (low.right - low.left);
    const { left, right, front, back } = isLong
      ? { left: low.front, right: low.back, front: -low.right, back: -low.left }
      : low;
    // A bell on the floor may sink into the base a little; a figure above it would float.
    const standing = room.filter(({ name }) => name !== 'Weight');
    const floor = bars.length > 0 ? 0 : lowest(standing.flatMap(({ solids }) => solids));
    const text = laidOut(lines, tall);
    const wide = Math.max((right - left) * scale, text.wide) + 2 * MARGIN;
    const deep = Math.max((back - front) * scale + 2 * MARGIN, LEAST_DEEP);
    /** From the room (x left, y up, z forward; metres) to the print. */
    const place = (x: number, y: number, z: number): [number, number, number] => {
      const [side, far] = isLong ? [-z, -x] : [x, -z];
      return [
        (side - (left + right) / 2) * scale,
        (far - (front + back) / 2) * scale,
        (y - floor) * scale + text.high - SINK,
      ];
    };
    const parts = room.map(({ name, solids }): Part => ({
      name,
      solids: solids.map(({ points, faces }) => {
        const placed = new Float32Array(points.length);
        for (let i = 0; i < points.length; i += 3) {
          placed.set(place(points[i] ?? 0, points[i + 1] ?? 0, points[i + 2] ?? 0), i);
        }
        return { points: placed, faces };
      }),
    }));
    const posts = bars.flatMap((bar) =>
      endsOfBar(bar, POST_IN).map(([x, y, z]) => {
        const [side, far, top] = place(x, y, z);
        return between([ring(side, far, text.high - SINK), ring(side, far, top)]);
      }),
    );
    parts.find(({ name }) => name === 'Bench')?.solids.push(...posts);
    const wall = -deep / 2;
    const letters = text.lines.flatMap(({ loops, width, z }) =>
      raised(loops, { x: -width / 2, z, back: wall + LETTERS_IN, front: wall - LETTERS_OUT }),
    );
    parts.push({ name: 'Base', solids: [base(wide, deep, text.high)] });
    parts.push({ name: 'Letters', solids: letters });
    const shown = parts.filter(({ solids }) => solids.length > 0);
    return { parts: shown, size: extent(shown) };
  }

  /** Everything in the pose, in the room: closed shapes in metres. */
  private room(pose: ShownPose, move: Move): Part[] {
    const count = this.shape.positions.length / 3;
    const placed = new Float32Array(count * 6);
    placeBody(this.data, this.shape, pose, placed);
    this.shorts.sink(placed);
    const points = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      // From the first point in the same place: only that one is moved under the shorts.
      const from = (this.first[i] ?? 0) * 6;
      points.set(placed.subarray(from, from + 3), i * 3);
    }
    const figure = [closed({ points, faces: this.shape.faces }, this.first)];
    const head = pose.bones.get('head');
    if (head) {
      for (const at of this.eyeAt) {
        const middle = at.clone().applyQuaternion(head.turn).add(head.at);
        figure.push(closed(solidOf(this.eye, (point) => point.add(middle))));
      }
    }
    this.gear.show(pose.gear);
    const closedAll = (groups: readonly Group[]) =>
      meshesOf(groups).map((mesh) => closed(solidOfMesh(mesh)));
    return [
      { name: 'Figure', solids: figure },
      { name: 'Hair', solids: [this.hair.in(pose)] },
      { name: 'Shorts', solids: [this.shorts.in(pose)] },
      { name: 'Weight', solids: closedAll([this.gear.root]) },
      // The base is the mat.
      {
        name: 'Bench',
        solids: closedAll((move.props ?? []).filter(({ kind }) => kind !== 'mat').map(prop)).map(
          grown,
        ),
      },
    ];
  }
}

/** Its top a little higher: a foot that only touches a box would come off it. */
const grown = ({ points, faces }: Solid): Solid => ({
  points: Array.from(points, (value, i) => (i % 3 === 1 && value > FLOOR ? value + GROWN : value)),
  faces,
});

const solidOfMesh = (mesh: Mesh) =>
  solidOf(mesh.geometry, (point) => point.applyMatrix4(mesh.matrixWorld));

function solidOf(geometry: Mesh['geometry'], move: (point: Vector3) => Vector3): Solid {
  const at = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const point = new Vector3();
  const points = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i += 1)
    move(point.fromBufferAttribute(at, i)).toArray(points, i * 3);
  const faces = index ? Array.from(index.array) : Array.from({ length: at.count }, (_, i) => i);
  return { points, faces };
}

const lowest = (things: readonly Solid[]): number => {
  let low = Infinity;
  for (const { points } of things) {
    for (let i = 1; i < points.length; i += 3) low = Math.min(low, points[i] ?? 0);
  }
  return low;
};

/** What stands or lies on the floor, seen from above; `front` and `back` along −z, as in the print. */
function footprint(things: readonly Solid[], bars: readonly Prop[]) {
  const low = { left: Infinity, right: -Infinity, front: Infinity, back: -Infinity };
  const take = (x: number, z: number) => {
    low.left = Math.min(low.left, x);
    low.right = Math.max(low.right, x);
    low.front = Math.min(low.front, -z);
    low.back = Math.max(low.back, -z);
  };
  const floor = bars.length > 0 ? -Infinity : lowest(things) + LOW;
  for (const { points } of things) {
    for (let i = 0; i < points.length; i += 3) {
      if ((points[i + 1] ?? 0) < floor) take(points[i] ?? 0, points[i + 2] ?? 0);
    }
  }
  for (const bar of bars) for (const [x, , z] of endsOfBar(bar)) take(x, z);
  return low;
}

/** Both ends of a bar in the room, or places a little inside of them. */
function endsOfBar({ at, size, turn = 0 }: Prop, inside = 0): [number, number, number][] {
  const half = (size?.[0] ?? 1.3) / 2 - inside;
  return [-half, half].map((side) => [
    at[0] + Math.cos(turn * DEG) * side,
    at[1],
    at[2] - Math.sin(turn * DEG) * side,
  ]);
}

/** The lines on the front of the base, from the top, and how high the base has to be for them. */
function laidOut(lines: readonly [string, string], tall: number) {
  const shown = lines
    .map((line, i) => {
      const { share, least } = i === 0 ? LARGE : SMALL;
      const size = Math.max(least, tall * share);
      return { ...layLetters(drawable(line).slice(0, MOST_LETTERS), size), size };
    })
    .filter(({ loops }) => loops.length > 0);
  const high = shown.reduce((sum, { size }) => sum + size + GAP, GAP + EDGE);
  let top = high - EDGE - GAP;
  return {
    high,
    wide: Math.max(0, ...shown.map(({ width }) => width)),
    lines: shown.map(({ loops, width, size }) => {
      const z = top - size;
      top = z - GAP;
      return { loops, width, z };
    }),
  };
}

const corners = (wide: number, deep: number, z: number): [number, number, number][] => [
  [-wide / 2, -deep / 2, z],
  [wide / 2, -deep / 2, z],
  [wide / 2, deep / 2, z],
  [-wide / 2, deep / 2, z],
];

/** A block with its upper edge cut off. */
const base = (wide: number, deep: number, high: number): Solid =>
  between([
    corners(wide, deep, 0),
    corners(wide, deep, high - EDGE),
    corners(wide - 2 * EDGE, deep - 2 * EDGE, high),
  ]);

const ring = (x: number, y: number, z: number): [number, number, number][] =>
  Array.from({ length: ROUND }, (_, i) => {
    const angle = (2 * Math.PI * i) / ROUND;
    return [x + Math.cos(angle) * POST, y + Math.sin(angle) * POST, z];
  });

function extent(parts: readonly Part[]): Statue['size'] {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const { points } of parts.flatMap(({ solids }) => solids)) {
    for (let i = 0; i < points.length; i += 1) {
      low[i % 3] = Math.min(low[i % 3] ?? 0, points[i] ?? 0);
      high[i % 3] = Math.max(high[i % 3] ?? 0, points[i] ?? 0);
    }
  }
  const [wide = 0, deep = 0, tall = 0] = high.map((value, axis) => value - (low[axis] ?? 0));
  return { wide, deep, high: tall };
}
