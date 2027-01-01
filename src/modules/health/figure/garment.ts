// Shorts and hair for the figurine: on the phone they are only painted on the body, and a print in one
// color would show a figure without them. Here they are thin shells of their own over the skin. Pure; tested
// in statue.test.ts.
import type { Shape } from './body-mesh';
import type { ShownPose } from './reel';
import { placeBody } from './skin';
import type { Solid } from './solid';
import type { BodyData } from './types';

export type Cut = {
  /** Which points of the body it covers, as it stands with its arms down. */
  covers: (x: number, y: number, z: number, point: number) => boolean;
  /** Heights its ends are brought to, so that they are straight. */
  ends?: readonly [low: number, high: number];
  /** How far it is from the skin, and how often it is drawn tight over what is under it. */
  out: number;
  tight: number;
  /** Whether it has legs, with cloth between them. */
  hangs?: boolean;
};

/** How far it goes into the body, so that it is one thing with it (metres). */
const INTO = 0.02;
/** How far the skin under it gives way, or it would show in a deep bend; less than `INTO`. */
const SUNK = 0.012;
/** The share of its distance from the skin that is left where it is tightest. */
const LEAST = 0.6;
/** Between the legs the cloth hangs straight from thigh to thigh, and the skin gives way more (metres). */
const MIDDLE = { all: 0.025, none: 0.1 } as const;
const SUNK_MIDDLE = 0.045;

export class Garment {
  private readonly shape: Shape;
  private readonly faces: readonly number[];
  /** Sides that only one triangle has: the hem. */
  private readonly rim: readonly (readonly [from: number, to: number])[];
  private readonly beside: readonly ReadonlySet<number>[];
  private readonly isRim: readonly boolean[];
  /** How much of each point hangs free, 0 to 1. */
  private readonly hangs: readonly number[];
  /** The points of the body it hides. */
  private readonly under: readonly number[];
  private readonly middle: (point: number) => number;

  constructor(
    private readonly data: BodyData,
    body: Shape,
    first: Uint32Array,
    private readonly cut: Cut,
  ) {
    const at = (point: number, axis: number) => body.positions[point * 3 + axis] ?? 0;
    const isIn = (point: number) => cut.covers(at(point, 0), at(point, 1), at(point, 2), point);
    const own = new Map<number, number>();
    const faces: number[] = [];
    for (let i = 0; i < body.faces.length; i += 3) {
      const points = [0, 1, 2].map((k) => first[body.faces[i + k] ?? 0] ?? 0);
      if (new Set(points).size < 3 || !points.every(isIn)) continue;
      for (const point of points) {
        if (!own.has(point)) own.set(point, own.size);
        faces.push(own.get(point) ?? 0);
      }
    }
    const points = [...own.keys()];
    const beside = points.map(() => new Set<number>());
    const sides = new Map<string, readonly [number, number]>();
    for (let i = 0; i < faces.length; i += 3) {
      for (let k = 0; k < 3; k += 1) {
        const a = faces[i + k] ?? 0;
        const b = faces[i + ((k + 1) % 3)] ?? 0;
        beside[a]?.add(b);
        beside[b]?.add(a);
        if (!sides.delete(`${b} ${a}`)) sides.set(`${a} ${b}`, [a, b]);
      }
    }
    this.faces = faces;
    this.rim = [...sides.values()];
    this.beside = beside;
    const ends = new Set(this.rim.flat());
    this.isRim = points.map((_, i) => ends.has(i));
    this.under = points.filter((_, i) => !ends.has(i));
    this.middle = (point) => {
      if (!cut.hangs) return 0;
      const share = (MIDDLE.none - Math.abs(at(point, 0))) / (MIDDLE.none - MIDDLE.all);
      return Math.min(1, Math.max(0, share));
    };
    this.hangs = points.map((point, i) => (ends.has(i) ? 0 : this.middle(point)));
    const pick = <T extends Float32Array | Uint8Array>(from: T, into: T, size: number): T => {
      points.forEach((point, i) => {
        for (let k = 0; k < size; k += 1) into[i * size + k] = from[point * size + k] ?? 0;
      });
      return into;
    };
    const count = points.length;
    const positions = pick(body.positions, new Float32Array(count * 3), 3);
    if (cut.ends) {
      const [low, high] = cut.ends;
      for (const i of ends) {
        const y = positions[i * 3 + 1] ?? 0;
        positions[i * 3 + 1] = y - low < high - y ? low : high;
      }
    }
    this.shape = {
      positions,
      normals: pick(body.normals, new Float32Array(count * 3), 3),
      bones: pick(body.bones, new Uint8Array(count * 4), 4),
      weights: pick(body.weights, new Float32Array(count * 4), 4),
      uvs: new Float32Array(0),
      faces: new Uint16Array(0),
    };
  }

  /** Makes room for it: pushes the skin in, where it is not at the hem. `placed` is as in `placeBody`. */
  sink(placed: Float32Array) {
    for (const point of this.under) {
      const deep = SUNK + (SUNK_MIDDLE - SUNK) * this.middle(point);
      for (let axis = 0; axis < 3; axis += 1) {
        const i = point * 6 + axis;
        placed[i] = (placed[i] ?? 0) - (placed[i + 3] ?? 0) * deep;
      }
    }
  }

  /** It in a pose, in the room. */
  in(pose: ShownPose): Solid {
    const count = this.isRim.length;
    const placed = new Float32Array(count * 6);
    placeBody(this.data, this.shape, pose, placed);
    const skin = Array.from({ length: count * 3 }, (_, i) => placed[axisAt(i)] ?? 0);
    const normal = Array.from({ length: count * 3 }, (_, i) => placed[axisAt(i) + 3] ?? 0);
    let cloth = skin;
    for (let time = 0; time < this.cut.tight; time += 1) {
      const before = cloth;
      cloth = before.map((value, i) => {
        const point = Math.floor(i / 3);
        const near = this.beside[point];
        if (!near || near.size === 0 || this.isRim[point]) return value;
        let sum = 0;
        for (const other of near) sum += before[other * 3 + (i % 3)] ?? 0;
        return (value + sum / near.size) / 2;
      });
    }
    // Only straight out from the skin: a point that slid aside would leave what it covered bare.
    const { out } = this.cut;
    const high = this.isRim.map((isRim, point) => {
      const away = [0, 1, 2].reduce((sum, axis) => {
        const i = point * 3 + axis;
        return sum + ((cloth[i] ?? 0) - (skin[i] ?? 0)) * (normal[i] ?? 0);
      }, 0);
      return isRim ? out : Math.max(out * LEAST, away + out / 2);
    });
    const outside = skin.map((value, i) => {
      const point = Math.floor(i / 3);
      const close = value + (normal[i] ?? 0) * (high[point] ?? out);
      return close + ((cloth[i] ?? 0) - close) * (this.hangs[point] ?? 0);
    });
    const inside = skin.map((value, i) => value - (normal[i] ?? 0) * INTO);
    const faces = [...this.faces];
    for (let i = 0; i < this.faces.length; i += 3) {
      const [a = 0, b = 0, c = 0] = this.faces.slice(i, i + 3);
      faces.push(a + count, c + count, b + count);
    }
    for (const [a, b] of this.rim) faces.push(b, a, a + count, b, a + count, b + count);
    return { points: [...outside, ...inside], faces };
  }
}

/** Where a coordinate is among the six numbers of each point. */
const axisAt = (i: number) => Math.floor(i / 3) * 6 + (i % 3);
