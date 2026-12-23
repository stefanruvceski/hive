// Turns the packed body into a skinned mesh and lights up the muscles that work.
import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  MeshStandardMaterial,
  Matrix4,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  type Texture,
  Vector3,
} from 'three';

import { FigureColors } from '@/constants/theme';

import { DEG } from './math';
import type { BodyPose } from './rig';
import type { BodyData } from './types';

function bytes(base64: string): Uint8Array {
  const text = atob(base64);
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out;
}

const shorts = (base64: string) => new Uint16Array(bytes(base64).buffer);
const scaled = (values: ArrayLike<number>, by: number) =>
  Float32Array.from(values, (value) => value / by);

type Shape = {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  bones: Uint8Array;
  weights: Float32Array;
  faces: Uint16Array | Uint32Array;
};

function unpack(data: BodyData): Shape {
  const packed = shorts(data.positions);
  const positions = new Float32Array(packed.length);
  packed.forEach((value, i) => {
    const axis = i % 3;
    const low = data.low[axis] ?? 0;
    positions[i] = low + (((data.high[axis] ?? 0) - low) * value) / 65535;
  });
  return {
    positions,
    normals: scaled(new Int8Array(bytes(data.normals).buffer), 127),
    uvs: scaled(shorts(data.uvs), 65535),
    bones: bytes(data.skinIndices),
    weights: scaled(bytes(data.skinWeights), 255),
    faces: shorts(data.faces),
  };
}

/**
 * Splits every triangle in four along a curve through its normals: rounder outlines on the phone
 * without downloading a heavier body. It runs over 40,000 edges, so it makes no objects on the way.
 */
export function rounded(shape: Shape): Shape {
  const count = shape.positions.length / 3;
  // A triangle has three edges, and most are shared by two.
  const most = count + shape.faces.length;
  const grown = <T extends Float32Array | Uint8Array>(into: T, from: T): T => {
    into.set(from);
    return into;
  };
  const p = grown(new Float32Array(most * 3), shape.positions);
  const n = grown(new Float32Array(most * 3), shape.normals);
  const uv = grown(new Float32Array(most * 2), shape.uvs);
  const bones = grown(new Uint8Array(most * 4), shape.bones);
  const weights = grown(new Float32Array(most * 4), shape.weights);
  const faces = new Uint32Array(shape.faces.length * 4);
  const middles = new Map<number, number>();
  let vertices = count;

  // The bones of both ends of an edge, heaviest first.
  const both = Array.from({ length: 8 }, () => ({ bone: 0, weight: 0 }));
  const blend = (index: number, a: number, b: number) => {
    for (const share of both) share.weight = 0;
    let used = 0;
    for (let i = 0; i < 8; i++) {
      const from = (i < 4 ? a : b) * 4 + (i % 4);
      const weight = weights[from] ?? 0;
      if (!weight) continue;
      const bone = bones[from] ?? 0;
      let at = 0;
      while (at < used && both[at]?.bone !== bone) at++;
      const share = both[at];
      if (!share) continue;
      share.bone = bone;
      share.weight += weight;
      if (at === used) used++;
    }
    both.sort((x, y) => y.weight - x.weight);
    let total = 0;
    for (let i = 0; i < 4; i++) total += both[i]?.weight ?? 0;
    for (let i = 0; i < 4; i++) {
      const weight = both[i]?.weight ?? 0;
      bones[index * 4 + i] = weight ? (both[i]?.bone ?? 0) : 0;
      weights[index * 4 + i] = weight / (total || 1);
    }
  };

  const middle = (a: number, b: number): number => {
    const key = a < b ? a * 65536 + b : b * 65536 + a;
    const known = middles.get(key);
    if (known !== undefined) return known;
    const index = vertices++;
    middles.set(key, index);
    let riseA = 0;
    let riseB = 0;
    let length = 0;
    for (let i = 0; i < 3; i++) {
      const d = (p[b * 3 + i] ?? 0) - (p[a * 3 + i] ?? 0);
      const normalA = n[a * 3 + i] ?? 0;
      const normalB = n[b * 3 + i] ?? 0;
      riseA += d * normalA;
      riseB -= d * normalB;
      length += (normalA + normalB) ** 2;
    }
    length = Math.sqrt(length) || 1;
    for (let i = 0; i < 3; i++) {
      const normalA = n[a * 3 + i] ?? 0;
      const normalB = n[b * 3 + i] ?? 0;
      const curve = (riseA * normalA + riseB * normalB) / 8;
      p[index * 3 + i] = ((p[a * 3 + i] ?? 0) + (p[b * 3 + i] ?? 0)) / 2 - curve;
      n[index * 3 + i] = (normalA + normalB) / length;
    }
    for (let i = 0; i < 2; i++) {
      uv[index * 2 + i] = ((uv[a * 2 + i] ?? 0) + (uv[b * 2 + i] ?? 0)) / 2;
    }
    blend(index, a, b);
    return index;
  };

  for (let i = 0; i < shape.faces.length; i += 3) {
    const a = shape.faces[i] ?? 0;
    const b = shape.faces[i + 1] ?? 0;
    const c = shape.faces[i + 2] ?? 0;
    const ab = middle(a, b);
    const bc = middle(b, c);
    const ca = middle(c, a);
    faces.set([a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca], i * 4);
  }
  return {
    positions: p.slice(0, vertices * 3),
    normals: n.slice(0, vertices * 3),
    uvs: uv.slice(0, vertices * 2),
    bones: bones.slice(0, vertices * 4),
    weights: weights.slice(0, vertices * 4),
    faces: vertices < 65536 ? new Uint16Array(faces) : faces,
  };
}

// The same body every time: worked out for the first figure, then shared by all of them.
let ready: { data: BodyData; shape: Shape } | null = null;

function shapeOf(data: BodyData): Shape {
  if (ready?.data !== data) ready = { data, shape: rounded(unpack(data)) };
  return ready.shape;
}

function eye(data: BodyData): Mesh {
  const radius = (data.joints['eyeRL']?.[0] ?? 0.016) * 0.955;
  const ball = new SphereGeometry(radius, 40, 60).rotateX(Math.PI / 2);
  const at = ball.getAttribute('position');
  const paint = new Float32Array(at.count * 3);
  const color = new Color();
  for (let i = 0; i < at.count; i++) {
    const off = Math.acos(Math.min(1, at.getZ(i) / radius)) / DEG;
    const ring = FigureColors.eye.find(([until]) => off < until);
    color.set(ring?.[1] ?? FigureColors.eyeWhite);
    paint.set([color.r, color.g, color.b], i * 3);
  }
  ball.setAttribute('color', new BufferAttribute(paint, 3));
  return new Mesh(ball, new MeshStandardMaterial({ vertexColors: true, roughness: 0.22 }));
}

export type BodyTextures = {
  /** Skin and clothes. */
  color: Texture;
  /** Relief: slope x and y, depth. */
  relief: Texture;
  /** Muscle fibres, and the distance to the muscle's edge. */
  lines: Texture;
  /** Which muscle each point belongs to, one number per texel. */
  muscles: Texture;
};

/** How brightly each muscle shines: x = main, y = helping. */
type Glow = Record<string, 'main' | 'helping'>;

const MAX_MUSCLES = 32;

export class BodyMesh {
  readonly root: SkinnedMesh;
  private readonly bones: Map<string, Bone>;
  private readonly shine = {
    uGlow: { value: new Float32Array(MAX_MUSCLES * 2) },
    uMuscles: { value: null as Texture | null },
    uLines: { value: null as Texture | null },
    uEffort: { value: 1 },
    uMain: { value: new Color(FigureColors.main) },
    uHelping: { value: new Color(FigureColors.helping) },
    uRim: { value: new Color(FigureColors.rim) },
  };

  constructor(
    private readonly data: BodyData,
    textures: BodyTextures,
  ) {
    const shape = shapeOf(data);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(shape.positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(shape.normals, 3));
    geometry.setAttribute('uv', new BufferAttribute(shape.uvs, 2));
    geometry.setAttribute('skinIndex', new BufferAttribute(shape.bones, 4));
    geometry.setAttribute('skinWeight', new BufferAttribute(shape.weights, 4));
    geometry.setIndex(new BufferAttribute(shape.faces, 1));

    this.shine.uMuscles.value = textures.muscles;
    this.shine.uLines.value = textures.lines;
    this.root = new SkinnedMesh(geometry, this.material(textures));
    this.root.castShadow = true;
    this.root.receiveShadow = true;
    this.root.frustumCulled = false;
    this.bones = new Map(
      data.bones.map((name) => {
        const bone = new Bone();
        bone.position.set(...(data.joints[name] ?? [0, 0, 0]));
        this.root.add(bone);
        return [name, bone] as const;
      }),
    );
    this.root.updateMatrixWorld(true);
    this.root.bind(new Skeleton([...this.bones.values()]), new Matrix4());

    const headAt = new Vector3(...(data.joints['head'] ?? [0, 0, 0]));
    for (const side of ['L', 'R'] as const) {
      const ball = eye(data);
      ball.position.set(...(data.joints[`eye${side}`] ?? [0, 0, 0])).sub(headAt);
      ball.position.z -= 0.0006;
      ball.rotation.y = side === 'L' ? 0.03 : -0.03;
      this.bones.get('head')?.add(ball);
    }
  }

  private material(textures: BodyTextures) {
    const material = new MeshStandardMaterial({
      map: textures.color,
      normalMap: textures.relief,
      roughness: 0.58,
      metalness: 0,
    });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.shine);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uMuscles, uLines;
          uniform vec2 uGlow[${MAX_MUSCLES}];
          uniform vec3 uMain, uHelping, uRim;
          uniform float uEffort;
          float mainGlow, helpGlow, fibre;
          vec2 glowAt(vec2 uv) {
            return uGlow[int(texture2D(uMuscles, uv).r * 255.0 + 0.5)];
          }
          vec2 smoothGlow(vec2 uv) {
            vec2 size = vec2(textureSize(uMuscles, 0));
            vec2 at = uv * size - 0.5;
            vec2 part = fract(at);
            vec2 base = (floor(at) + 0.5) / size;
            vec2 next = 1.0 / size;
            return mix(
              mix(glowAt(base), glowAt(base + vec2(next.x, 0.0)), part.x),
              mix(glowAt(base + vec2(0.0, next.y)), glowAt(base + next), part.x),
              part.y);
          }`,
        )
        .replace(
          '#include <map_fragment>',
          `vec4 skin = texture2D(map, vMapUv);
          vec4 relief = texture2D(normalMap, vMapUv);
          vec2 lines = texture2D(uLines, vMapUv).rg;
          vec2 glow = smoothGlow(vMapUv) * lines.g;
          fibre = lines.r;
          mainGlow = smoothstep(0.25, 0.75, glow.x);
          helpGlow = smoothstep(0.25, 0.75, glow.y) * (1.0 - mainGlow);
          float depth = (0.62 + 0.62 * relief.b) * mix(1.0, 0.62 + 0.62 * fibre, 0.75);
          diffuseColor.rgb = mix(skin.rgb, uHelping * depth, helpGlow * (0.66 + 0.18 * uEffort));
          diffuseColor.rgb = mix(diffuseColor.rgb, uMain * depth, mainGlow * (0.9 + 0.1 * uEffort));
          diffuseColor.a = 1.0;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor = roughness - 0.16 * (mainGlow + helpGlow) * (1.0 - 0.5 * fibre);',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `vec3 slope = vec3(relief.xy * 2.0 - 1.0, 0.0);
          slope.z = sqrt(max(0.05, 1.0 - dot(slope.xy, slope.xy)));
          normal = normalize(tbn * slope);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `totalEmissiveRadiance += (uMain * mainGlow * 0.16 + uHelping * helpGlow * 0.05) * uEffort;
          float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.2);
          totalEmissiveRadiance += uRim * edge * 0.12;`,
        );
    };
    return material;
  }

  /** Which muscles light up. */
  light(main: readonly string[], helping: readonly string[]) {
    const glow: Glow = {};
    for (const name of helping) glow[name] = 'helping';
    for (const name of main) glow[name] = 'main';
    const values = this.shine.uGlow.value;
    values.fill(0);
    this.data.muscles.forEach((name, i) => {
      if (glow[name] === 'main') values[(i + 1) * 2] = 1;
      if (glow[name] === 'helping') values[(i + 1) * 2 + 1] = 1;
    });
  }

  apply(pose: BodyPose) {
    for (const [name, { at, turn }] of pose.bones) {
      const bone = this.bones.get(name);
      bone?.position.copy(at);
      bone?.quaternion.copy(turn);
    }
    this.shine.uEffort.value = pose.effort;
  }

  dispose() {
    this.root.geometry.dispose();
    (this.root.material as MeshStandardMaterial).dispose();
    this.root.skeleton.dispose();
  }
}
