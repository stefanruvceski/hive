// Draws the figure as an ink drawing for an e-reader: four greys, dark outlines, and the muscles that
// work hatched like in an old anatomy book. It paints every triangle itself and needs no graphics chip,
// so a drawing is the same on every phone and in a test. Pure; tested in ink.test.ts.
import {
  Box3,
  type BufferAttribute,
  type Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  SphereGeometry,
  Vector3,
} from 'three';

import { bytesOf, type Shape, unpack } from './body-mesh';
import { endsOf } from './ends';
import { GearShelf, meshesOf, prop } from './gear';
import { DEG } from './math';
import { Reel, type ShownPose } from './reel';
import { Rig } from './rig';
import { placeBody } from './skin';
import type { Solid } from './solid';
import { FIELD_OF_VIEW, type Show } from './stage';
import type { BodyData } from './types';

/** What the drawing needs of the body's textures, for each point of it (scripts/figure/body/ink.py). */
export type InkData = { tones: string; muscles: string };

export type InkPicture = { width: number; height: number; grey: Uint8Array };

/** The four greys of the paper, from black. */
const GREYS = [0, 85, 170, 255] as const;
const [BLACK, DARK, LIGHT, WHITE] = GREYS;

/** Which part a pixel shows: outlines run where two of them meet. */
const NOTHING = 0;
const SHADOW = 1;
const BODY = 2;
const THING = 3;

const HATCH = 7;
const MAIN_LINE = 4;
const HELPING_LINE = 2;
/** Two points this far apart in depth (metres) are not one surface. */
const STEP = 0.045;

/** Where the camera stands, in metres; how large the figure is follows from `fit`. */
const DISTANCE = 6;
const MIDDLE = 0.9;
/** What is around the middle of a joint. */
const AROUND_BONE = 0.075;
/** How far to the side a weight is in one hand, and not in front of the body. */
const HIDDEN = 0.08;
/** A short shadow: a long one would leave the paper. */
const SHADOW_LENGTH = 0.25;
/** White around the drawing, in pixels. */
const MARGIN = 8;
/** White between the two drawings, as a share of the page's width; the arrow stands in it. */
const GAP = 0.1;

/** How dark a thing is on paper: iron stays dark, and a mat becomes light enough to see the body on it. */
function inkOf({ material }: Mesh): number {
  if (!(material instanceof MeshStandardMaterial)) return DARK;
  const color = material.color.getHex();
  const bright =
    (((color >> 16) & 255) * 77 + ((color >> 8) & 255) * 150 + (color & 255) * 29) >> 8;
  return Math.min(WHITE, 30 + bright * 1.3);
}

/** Seen from behind, a bell on the far side is hidden by the trunk: then it is the other shoulder's turn. */
function turnFor({ gear }: ShownPose, turn: number): number {
  const side = gear.reduce((sum, { at }) => sum + at.x, 0) / (gear.length || 1);
  const isHidden = Math.abs(turn) > 90 && side * Math.sin(turn * DEG) < -HIDDEN;
  return isHidden ? -turn : turn;
}

/** What the camera sees of a drawing before it is brought closer. */
class Bounds {
  private readonly low = { x: Infinity, y: Infinity };
  private readonly high = { x: -Infinity, y: -Infinity };

  take({ x, y }: Vector3) {
    this.low.x = Math.min(this.low.x, x);
    this.low.y = Math.min(this.low.y, y);
    this.high.x = Math.max(this.high.x, x);
    this.high.y = Math.max(this.high.y, y);
  }

  /** In pixels of a page. */
  on(width: number, height: number) {
    return {
      wide: ((this.high.x - this.low.x) * width) / 2,
      tall: ((this.high.y - this.low.y) * height) / 2,
    };
  }

  /** Makes it `size` times larger, with its middle on the middle of the page. */
  closer(size: number): Matrix4 {
    const { low, high } = this;
    return new Matrix4()
      .makeScale(size, size, 1)
      .setPosition((-size * (low.x + high.x)) / 2, (-size * (low.y + high.y)) / 2, 0);
  }
}

const farthest = (points: ArrayLike<number>): number => {
  let most = 0;
  for (let i = 0; i < points.length; i += 1) most = Math.max(most, Math.abs(points[i] ?? 0));
  return most;
};

/** With points of its own for each triangle: then no edge is rounded. */
const apart = ({ points, faces }: Solid): Solid => ({
  points: Array.from(faces, (at) => [0, 1, 2].map((axis) => points[at * 3 + axis] ?? 0)).flat(),
  faces: Array.from(faces, (_, i) => i),
});

/** A normal for each point, the mean of the triangles around it. */
function smooth(points: ArrayLike<number>, faces: ArrayLike<number>): Float32Array {
  const normals = new Float32Array(points.length);
  for (let i = 0; i < faces.length; i += 3) {
    const [a = 0, b = 0, c = 0] = [faces[i], faces[i + 1], faces[i + 2]].map((at) => (at ?? 0) * 3);
    const side = (to: number, axis: number) => (points[to + axis] ?? 0) - (points[a + axis] ?? 0);
    const across = [
      side(b, 1) * side(c, 2) - side(b, 2) * side(c, 1),
      side(b, 2) * side(c, 0) - side(b, 0) * side(c, 2),
      side(b, 0) * side(c, 1) - side(b, 1) * side(c, 0),
    ];
    for (const at of [a, b, c]) {
      across.forEach((value, axis) => (normals[at + axis] = (normals[at + axis] ?? 0) + value));
    }
  }
  return normals;
}

export class InkStage {
  private readonly shape: Shape;
  private readonly tones: Uint8Array;
  private readonly muscles: Uint8Array;
  private readonly rig: Rig;
  private readonly gear = new GearShelf();
  private readonly eye: Mesh;
  private readonly camera: PerspectiveCamera;
  private readonly depth: Float32Array;
  private readonly tone: Float32Array;
  private readonly part: Uint8Array;
  private readonly glow: Uint8Array;
  private readonly gap: number;

  constructor(
    private readonly data: BodyData,
    ink: InkData,
    private readonly width: number,
    private readonly height: number,
  ) {
    this.shape = unpack(data);
    this.tones = bytesOf(ink.tones);
    this.muscles = bytesOf(ink.muscles);
    this.rig = new Rig(data);
    this.eye = new Mesh(new SphereGeometry((data.joints['eyeRL']?.[0] ?? 0.016) * 0.95, 8, 6));
    this.camera = new PerspectiveCamera(FIELD_OF_VIEW, width / height, 0.1, 30);
    const pixels = width * height;
    this.gap = Math.round(width * GAP);
    this.depth = new Float32Array(pixels);
    this.tone = new Float32Array(pixels);
    this.part = new Uint8Array(pixels);
    this.glow = new Uint8Array(pixels);
  }

  /**
   * Where a repetition starts and where it ends, on one page; a single drawing when nothing moves, as in a
   * plank.
   */
  draw({ move, tracks, main, helping }: Show, kg: number, turn: number): InkPicture {
    const reel = new Reel(this.rig, move, tracks, kg);
    const shine = new Uint8Array(this.data.muscles.length + 1);
    this.data.muscles.forEach((name, i) => {
      shine[i + 1] = main.includes(name) ? MAIN_LINE : helping.includes(name) ? HELPING_LINE : 0;
    });
    const props = (move.props ?? []).map(prop);
    const times = endsOf(reel, move);
    this.look(turnFor(reel.at(times.at(-1) ?? 0), turn) * DEG);
    this.clear();
    const { places, arrow } = this.fit(times, reel, props);
    const middle = this.seen.clone();
    for (const { time, x, y } of places) {
      this.seen.makeTranslation(x, y, 0).multiply(middle);
      this.pose(reel.at(time), shine, props);
    }
    const grey = this.ink();
    if (arrow) this.arrow(grey, arrow);
    return { width: this.width, height: this.height, grey };
  }

  /**
   * A model of closed shapes in millimetres, z up, each in its own tone, seen from `turn` degrees around it.
   * `sharp` ones have flat sides; the others are round.
   */
  model(
    shapes: readonly { solid: Solid; tone: number; sharp: boolean }[],
    turn: number,
  ): InkPicture {
    this.look(turn * DEG);
    this.clear();
    // The room is in metres with y up; what is this large stands as tall in it as the figure.
    const scale = 1.8 / Math.max(1, ...shapes.map(({ solid }) => farthest(solid.points)));
    const bounds = new Bounds();
    const point = new Vector3();
    const shown = shapes.map(({ solid, tone, sharp }) => {
      const { points, faces } = sharp ? apart(solid) : solid;
      const room = new Float32Array(points.length);
      for (let i = 0; i < points.length; i += 3) {
        point.set(points[i] ?? 0, points[i + 2] ?? 0, -(points[i + 1] ?? 0)).multiplyScalar(scale);
        point.toArray(room, i);
        bounds.take(point.applyMatrix4(this.seen));
      }
      return { points: room, faces, tone };
    });
    const { width, height } = this;
    const { wide, tall } = bounds.on(width, height);
    const size = Math.min((width - 2 * MARGIN) / wide, (height - 2 * MARGIN) / tall);
    this.seen.premultiply(bounds.closer(size));
    for (const { points, faces, tone } of shown) {
      const normals = smooth(points, faces);
      this.room(points.length / 3);
      for (let i = 0; i < points.length; i += 3) {
        this.put(
          i / 3,
          points[i] ?? 0,
          points[i + 1] ?? 0,
          points[i + 2] ?? 0,
          normals[i] ?? 0,
          normals[i + 1] ?? 0,
          normals[i + 2] ?? 0,
        );
      }
      for (let i = 0; i < faces.length; i += 3) {
        this.triangle(faces[i] ?? 0, faces[i + 1] ?? 0, faces[i + 2] ?? 0, THING, tone, 0);
      }
    }
    return { width, height, grey: this.ink() };
  }

  private clear() {
    this.depth.fill(Infinity);
    this.part.fill(NOTHING);
    this.tone.fill(WHITE);
    this.glow.fill(0);
  }

  private pose(pose: ShownPose, shine: Uint8Array, props: readonly Group[]) {
    this.body(pose, shine);
    this.gear.show(pose.gear);
    const head = pose.bones.get('head');
    const headAt = this.data.joints['head'];
    for (const side of ['L', 'R']) {
      const at = this.data.joints[`eye${side}`];
      if (!head || !headAt || !at) continue;
      this.eye.position
        .set(at[0] - headAt[0], at[1] - headAt[1], at[2] - headAt[2])
        .applyQuaternion(head.turn)
        .add(head.at);
      this.eye.updateMatrixWorld(true);
      this.mesh(this.eye, BODY, BLACK);
    }
    for (const mesh of meshesOf([this.gear.root, ...props])) this.mesh(mesh, THING, inkOf(mesh));
  }

  /** In the middle of the page, between the two drawings: a triangle from the first to the second. */
  private arrow(grey: Uint8Array, way: 'right' | 'down') {
    const { width, height } = this;
    const size = Math.round(this.gap / 4);
    for (let along = -size; along < size; along += 1) {
      const half = (size - along) / 2;
      for (let across = Math.ceil(-half); across < half; across += 1) {
        const [x, y] = way === 'right' ? [along, across] : [across, along];
        grey[((height >> 1) + y) * width + (width >> 1) + x] = BLACK;
      }
    }
  }

  /** From eight degrees above, like the figure on the phone at first. */
  private look(turn: number) {
    const { camera } = this;
    const tilt = 8 * DEG;
    camera.position.set(
      Math.sin(turn) * Math.cos(tilt) * DISTANCE,
      MIDDLE + Math.sin(tilt) * DISTANCE,
      Math.cos(turn) * Math.cos(tilt) * DISTANCE,
    );
    camera.lookAt(0, MIDDLE, 0);
    camera.updateMatrixWorld(true);
    this.light.set(Math.sin(turn - 0.75), 0.9, Math.cos(turn - 0.75)).normalize();
    this.seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  }

  /**
   * Brings the figure as close as the paper allows, the same for both drawings, so what moved is easy to
   * see. They stand beside each other, or under each other when a lying figure becomes larger that way.
   */
  private fit(times: readonly number[], reel: Reel, props: readonly Group[]) {
    const bounds = new Bounds();
    const point = new Vector3();
    const sides = [-AROUND_BONE, AROUND_BONE];
    const box = new Box3();
    for (const time of times) {
      const { bones, gear } = reel.at(time);
      for (const { at } of bones.values()) {
        for (const side of sides) {
          for (const up of sides) {
            // Around the joint as the camera sees it: to the side and up.
            point.set(side, up, 0).applyQuaternion(this.camera.quaternion).add(at);
            bounds.take(point.applyMatrix4(this.seen));
          }
        }
      }
      this.gear.show(gear);
      for (const mesh of meshesOf([this.gear.root, ...props])) {
        box.setFromBufferAttribute(mesh.geometry.getAttribute('position') as BufferAttribute);
        for (const x of [box.min.x, box.max.x]) {
          for (const y of [box.min.y, box.max.y]) {
            for (const z of [box.min.z, box.max.z]) {
              point.set(x, y, z).applyMatrix4(mesh.matrixWorld);
              bounds.take(point.applyMatrix4(this.seen));
            }
          }
        }
      }
    }

    const { width, height, gap } = this;
    const { wide, tall } = bounds.on(width, height);
    const roomX = width - 2 * MARGIN;
    const roomY = height - 2 * MARGIN;
    const isOne = times.length < 2;
    const beside = Math.min((roomX - gap) / 2 / wide, roomY / tall);
    const below = Math.min(roomX / wide, (roomY - gap) / 2 / tall);
    const size = isOne ? Math.min(roomX / wide, roomY / tall) : Math.max(beside, below);
    this.seen.premultiply(bounds.closer(size));
    // From the middle of the page to the middle of each drawing, in halves of the page.
    const isBeside = beside >= below;
    const x = isOne || !isBeside ? 0 : (size * wide + gap) / width;
    const y = isOne || isBeside ? 0 : (size * tall + gap) / height;
    return {
      places: times.map((time, i) => (i === 0 ? { time, x: -x, y } : { time, x, y: -y })),
      arrow: isOne ? null : isBeside ? ('right' as const) : ('down' as const),
    };
  }

  private readonly light = new Vector3();
  private readonly seen = new Matrix4();
  /** Screen x and y, distance, and light for each point of what is being painted. */
  private points = new Float32Array(0);

  private room(count: number) {
    if (this.points.length < count * 4) this.points = new Float32Array(count * 4);
    return this.points;
  }

  private put(i: number, x: number, y: number, z: number, nx: number, ny: number, nz: number) {
    const e = this.seen.elements;
    const w = (e[3] ?? 0) * x + (e[7] ?? 0) * y + (e[11] ?? 0) * z + (e[15] ?? 0);
    const sx = ((e[0] ?? 0) * x + (e[4] ?? 0) * y + (e[8] ?? 0) * z + (e[12] ?? 0)) / w;
    const sy = ((e[1] ?? 0) * x + (e[5] ?? 0) * y + (e[9] ?? 0) * z + (e[13] ?? 0)) / w;
    const { points, light } = this;
    points[i * 4] = ((sx + 1) / 2) * this.width;
    points[i * 4 + 1] = ((1 - sy) / 2) * this.height;
    points[i * 4 + 2] = w;
    const length = Math.hypot(nx, ny, nz) || 1;
    points[i * 4 + 3] = (nx * light.x + ny * light.y + nz * light.z) / length;
  }

  /** The body's points in the room, with their normals. */
  private placed = new Float32Array(0);

  /** The body flattened to the floor, away from the light: without it the figure floats. */
  private shadow(count: number, faces: Shape['faces']) {
    const { light, placed } = this;
    for (let i = 0; i < count; i += 1) {
      const up = Math.max(0, placed[i * 6 + 1] ?? 0);
      const x = (placed[i * 6] ?? 0) - (light.x / light.y) * up * SHADOW_LENGTH;
      const z = (placed[i * 6 + 2] ?? 0) - (light.z / light.y) * up * SHADOW_LENGTH;
      this.put(i, x, 0, z, 0, 1, 0);
    }
    for (let i = 0; i < faces.length; i += 3) {
      this.triangle(faces[i] ?? 0, faces[i + 1] ?? 0, faces[i + 2] ?? 0, SHADOW, 0, 0);
    }
  }

  private body(pose: ShownPose, shine: Uint8Array) {
    const { faces } = this.shape;
    const count = this.shape.positions.length / 3;
    this.room(count);
    if (this.placed.length !== count * 6) this.placed = new Float32Array(count * 6);
    placeBody(this.data, this.shape, pose, this.placed);
    this.shadow(count, faces);
    for (let i = 0; i < count; i += 1) {
      const at = i * 6;
      const p = this.placed;
      this.put(
        i,
        p[at] ?? 0,
        p[at + 1] ?? 0,
        p[at + 2] ?? 0,
        p[at + 3] ?? 0,
        p[at + 4] ?? 0,
        p[at + 5] ?? 0,
      );
    }
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i] ?? 0;
      const tone = this.tones[a] ?? 0;
      this.triangle(
        a,
        faces[i + 1] ?? 0,
        faces[i + 2] ?? 0,
        BODY,
        tone,
        shine[this.muscles[a] ?? 0] ?? 0,
      );
    }
  }

  private mesh(mesh: Mesh, part: number, tone: number) {
    const at = mesh.geometry.getAttribute('position');
    const normal = mesh.geometry.getAttribute('normal');
    const index = mesh.geometry.getIndex();
    this.room(at.count);
    const point = new Vector3();
    const way = new Vector3();
    for (let i = 0; i < at.count; i += 1) {
      point.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld);
      way.fromBufferAttribute(normal, i).transformDirection(mesh.matrixWorld);
      this.put(i, point.x, point.y, point.z, way.x, way.y, way.z);
    }
    const count = index?.count ?? at.count;
    const corner = (i: number) => index?.getX(i) ?? i;
    for (let i = 0; i < count; i += 3) {
      this.triangle(corner(i), corner(i + 1), corner(i + 2), part, tone, 0);
    }
  }

  private triangle(a: number, b: number, c: number, part: number, tone: number, glow: number) {
    const { points, width, height } = this;
    const ax = points[a * 4] ?? 0,
      ay = points[a * 4 + 1] ?? 0;
    const bx = points[b * 4] ?? 0,
      by = points[b * 4 + 1] ?? 0;
    const cx = points[c * 4] ?? 0,
      cy = points[c * 4 + 1] ?? 0;
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    // Turned away from the eye.
    if (area >= 0) return;
    const left = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
    const right = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
    const top = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
    const bottom = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
    const az = points[a * 4 + 2] ?? 0,
      bz = points[b * 4 + 2] ?? 0,
      cz = points[c * 4 + 2] ?? 0;
    const al = points[a * 4 + 3] ?? 0,
      bl = points[b * 4 + 3] ?? 0,
      cl = points[c * 4 + 3] ?? 0;
    for (let y = top; y <= bottom; y += 1) {
      const py = y + 0.5;
      for (let x = left; x <= right; x += 1) {
        const px = x + 0.5;
        const u = ((cx - bx) * (py - by) - (cy - by) * (px - bx)) / area;
        const v = ((ax - cx) * (py - cy) - (ay - cy) * (px - cx)) / area;
        const w = 1 - u - v;
        if (u < 0 || v < 0 || w < 0) continue;
        const i = y * width + x;
        const z = u * az + v * bz + w * cz;
        if (z >= (this.depth[i] ?? 0)) continue;
        this.depth[i] = z;
        this.part[i] = part;
        this.glow[i] = glow;
        // Half light in the shade, so a dark corner still shows its shape.
        this.tone[i] = tone * (0.72 + 0.5 * (u * al + v * bl + w * cl));
      }
    }
  }

  /** From light and distance to ink on paper. It runs over every pixel, so it makes no objects. */
  private ink(): Uint8Array {
    const { width, height, part, tone, glow } = this;
    const out = new Uint8Array(width * height).fill(WHITE);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = y * width + x;
        const here = part[i] ?? NOTHING;
        if (
          (x + 1 < width && this.isEdge(i, i + 1, here)) ||
          (y + 1 < height && this.isEdge(i, i + width, here)) ||
          (x > 0 && this.isEdge(i, i - 1, here)) ||
          (y > 0 && this.isEdge(i, i - width, here))
        ) {
          out[i] = BLACK;
        } else if (here === SHADOW) {
          out[i] = LIGHT;
        } else if (here > SHADOW) {
          const t = tone[i] ?? 0;
          const isHatched = (glow[i] ?? 0) > (x + y) % HATCH;
          out[i] = isHatched || t < 50 ? BLACK : t < 95 ? DARK : t < 150 ? LIGHT : WHITE;
        }
      }
    }
    return out;
  }

  /** Whether an outline runs between a pixel and the one beside it. */
  private isEdge(i: number, beside: number, here: number): boolean {
    const there = this.part[beside] ?? NOTHING;
    if (here <= SHADOW && there <= SHADOW) return false;
    return there !== here || (this.depth[beside] ?? 0) - (this.depth[i] ?? 0) > STEP;
  }
}
