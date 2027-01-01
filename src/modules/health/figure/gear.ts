// Kettlebells, dumbbells, bars and benches, built from simple shapes.
import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector2,
} from 'three';

import { FigureColors } from '@/constants/theme';

import { DEG, vec } from './math';
import { bellRadius, type HeldGear } from './rig';
import type { GearKind, Prop } from './types';

const iron = () =>
  new MeshStandardMaterial({ color: FigureColors.iron, roughness: 0.42, metalness: 0.55 });
const steel = () =>
  new MeshStandardMaterial({ color: FigureColors.steel, roughness: 0.3, metalness: 0.7 });

/** The middle of the handle is the origin; the ball hangs along −y. */
function kettlebell(kg: number): Group {
  const group = new Group();
  const size = Math.cbrt(kg / 16);
  const radius = bellRadius(kg);
  const drop = radius + 0.062;
  const outline = Array.from({ length: 31 }, (_, i) => {
    const angle = -Math.PI / 2 + (Math.PI * i) / 30;
    const y = Math.max(Math.sin(angle) * radius, -radius * 0.86);
    return new Vector2(i === 0 ? 0 : Math.cos(angle) * radius, y);
  });
  const ball = new Mesh(new LatheGeometry(outline, 40), iron());
  ball.position.y = -drop;
  const foot = -drop + radius * 0.72;
  const points: readonly (readonly [number, number])[] = [
    [-0.048 * size, foot],
    [-0.07, -0.062],
    [-0.066, -0.028],
    [-0.0475, -0.004],
    [0, 0],
    [0.0475, -0.004],
    [0.066, -0.028],
    [0.07, -0.062],
    [0.048 * size, foot],
  ];
  const curve = new CatmullRomCurve3(points.map(([x, y]) => vec(x, y, 0)));
  const handle = new Mesh(new TubeGeometry(curve, 56, 0.0165, 14), iron());
  const band = new Mesh(
    new SphereGeometry(radius * 1.012, 48, 6, 0, Math.PI * 2, Math.PI * 0.4, Math.PI * 0.075),
    new MeshStandardMaterial({ color: FigureColors.bell(kg), roughness: 0.5 }),
  );
  band.position.y = -drop;
  group.add(ball, handle, band);
  return group;
}

/** A bar along x with `plates` as [distance, radius, thickness]. */
function bar(
  length: number,
  thickness: number,
  plates: readonly (readonly [number, number, number])[],
): Group {
  const group = new Group();
  const along = (radius: number, height: number, x: number, material: MeshStandardMaterial) => {
    const mesh = new Mesh(new CylinderGeometry(radius, radius, height, 32), material);
    mesh.rotation.z = 90 * DEG;
    mesh.position.x = x;
    return mesh;
  };
  group.add(along(thickness, length, 0, steel()));
  for (const [x, radius, height] of plates) {
    group.add(along(radius, height, x, iron()), along(radius, height, -x, iron()));
  }
  return group;
}

function build(kind: GearKind, kg: number): Group {
  switch (kind) {
    case 'kettlebell':
      return kettlebell(kg);
    case 'dumbbell': {
      const size = Math.cbrt(kg / 16);
      return bar(0.3, 0.015, [
        [0.095, 0.075 * size, 0.045],
        [0.135, 0.06 * size, 0.03],
      ]);
    }
    case 'barbell':
      return bar(1.9, 0.014, [
        [0.72, 0.2, 0.045],
        [0.765, 0.15, 0.03],
      ]);
    case 'plate':
      return bar(0.05, 0.02, [[0.0, 0.2, 0.04]]);
    case 'bar':
    case 'none':
      return new Group();
  }
}

export function prop({ kind, at, size, turn = 0 }: Prop): Group {
  const group = new Group();
  if (kind === 'bar') {
    group.add(bar(size?.[0] ?? 1.3, 0.016, []));
  } else {
    const [x, y, z] =
      size ?? { bench: [0.3, 0.09, 1.2], box: [0.5, 0.4, 0.4], mat: [0.7, 0.012, 1.9] }[kind];
    const material = new MeshStandardMaterial({
      color: kind === 'mat' ? FigureColors.mat : FigureColors.pad,
      roughness: 0.8,
    });
    const top = new Mesh(new BoxGeometry(x, y, z), material);
    top.position.y = -y / 2;
    group.add(top);
    if (kind === 'bench') {
      for (const end of [-1, 1]) {
        const height = at[1] - y;
        const leg = new Mesh(new BoxGeometry(x * 0.8, height, 0.05), steel());
        leg.position.set(0, -y - height / 2, end * (z / 2 - 0.12));
        group.add(leg);
      }
    }
  }
  group.position.set(...at);
  group.rotation.y = turn * DEG;
  shaded(group);
  return group;
}

/** What is shown of these, each with its place in the room. */
export function meshesOf(groups: readonly Group[]): Mesh[] {
  const meshes: Mesh[] = [];
  for (const group of groups) {
    group.updateMatrixWorld(true);
    group.traverseVisible((child) => {
      if (child instanceof Mesh) meshes.push(child);
    });
  }
  return meshes;
}

function shaded(group: Group) {
  group.traverse((child) => {
    child.castShadow = true;
    child.receiveShadow = true;
  });
}

/** Keeps one model per weight, so changing the bell does not build it again. */
export class GearShelf {
  readonly root = new Group();
  private readonly models = new Map<string, Group>();
  private readonly up = vec();
  private readonly across = vec();
  private readonly basis = new Matrix4();

  show(held: readonly HeldGear[]) {
    for (const model of this.models.values()) model.visible = false;
    held.forEach(({ kind, kg, at, axis, down }, i) => {
      const key = `${kind}-${kg}-${i}`;
      let model = this.models.get(key);
      if (!model) {
        model = build(kind, kg);
        shaded(model);
        this.models.set(key, model);
        this.root.add(model);
      }
      this.up.copy(down).addScaledVector(axis, -down.dot(axis)).normalize().negate();
      this.across.crossVectors(axis, this.up);
      model.visible = true;
      model.position.copy(at);
      model.quaternion.setFromRotationMatrix(this.basis.makeBasis(axis, this.up, this.across));
    });
  }
}
