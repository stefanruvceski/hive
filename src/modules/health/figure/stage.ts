// The scene around the figure: light, floor shadow, camera. Knows nothing about React or Expo.
import {
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  type WebGLRenderer,
} from 'three';

import { FigureColors } from '@/constants/theme';

import { BodyMesh, type BodyTextures } from './body-mesh';
import { GearShelf, prop } from './gear';
import { DEG } from './math';
import { Reel, type ShownPose } from './reel';
import { Rig } from './rig';
import type { BodyData, Move, Tracks } from './types';

export type Show = {
  move: Move;
  tracks: Tracks;
  main: readonly string[];
  helping: readonly string[];
};

export type View = {
  /** Around the figure, in degrees: 0 = from the front. */
  turn: number;
  /** Above the figure, in degrees. */
  tilt: number;
  /** 1 = the whole movement fits. */
  zoom: number;
};

export const FIELD_OF_VIEW = 26;

/** The space a movement needs, so that the camera shows all of it. */
export type Frame = { middle: number; radius: number };

export class Stage {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 30);
  private readonly key = new DirectionalLight(FigureColors.sun, 2.7);
  private readonly back = new DirectionalLight(FigureColors.sky, 1.5);
  private readonly body: BodyMesh;
  private readonly gear = new GearShelf();
  private props = new Group();
  private readonly rig: Rig;
  private current: Show | null = null;
  private reel: { played: Reel; kg: number } | null = null;
  private frame: Frame = { middle: 0.95, radius: 1 };

  constructor(
    private readonly renderer: WebGLRenderer,
    data: BodyData,
    textures: BodyTextures,
  ) {
    this.rig = new Rig(data);
    this.body = new BodyMesh(data, textures);
    renderer.setClearColor(0, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.015;
    this.key.shadow.radius = 4;
    Object.assign(this.key.shadow.camera, { left: -1.7, right: 1.7, top: 2.3, bottom: -1.7 });
    const floor = new Mesh(new PlaneGeometry(8, 8), new ShadowMaterial({ opacity: 0.32 }));
    floor.rotation.x = -90 * DEG;
    floor.receiveShadow = true;
    this.scene.add(
      new HemisphereLight(FigureColors.air, FigureColors.ground, 1.2),
      this.key,
      this.back,
      floor,
      this.body.root,
      this.gear.root,
      this.props,
    );
  }

  show(next: Show) {
    if (this.current === next) return;
    this.current = next;
    this.reel = null;
    this.body.light(next.main, next.helping);
    this.scene.remove(this.props);
    release(this.props);
    this.props = new Group();
    for (const item of next.move.props ?? []) this.props.add(prop(item));
    this.scene.add(this.props);
  }

  render(time: number, kg: number, view: View, width: number, height: number) {
    if (!this.current) return;
    const pose = this.play(this.current, kg).at(time);
    this.body.apply(pose);
    this.gear.show(pose.gear);
    const aspect = width / height;
    const half = (FIELD_OF_VIEW / 2) * DEG;
    const room = this.frame.radius / Math.min(Math.tan(half), Math.tan(half) * aspect);
    const distance = (room * 1.06 + 0.25) / view.zoom;
    const turn = view.turn * DEG;
    const tilt = view.tilt * DEG;
    const { camera } = this;
    camera.aspect = aspect;
    camera.position.set(
      Math.sin(turn) * Math.cos(tilt) * distance,
      this.frame.middle + Math.sin(tilt) * distance,
      Math.cos(turn) * Math.cos(tilt) * distance,
    );
    camera.lookAt(0, this.frame.middle, 0);
    camera.updateProjectionMatrix();
    // The light comes along, so the side you look at is never in the dark.
    this.key.position.set(Math.sin(turn - 0.55) * 3.2, 4, Math.cos(turn - 0.55) * 3.2);
    this.back.position.set(Math.sin(turn + 2.6) * 3, 2.4, Math.cos(turn + 2.6) * 3);
    this.renderer.render(this.scene, camera);
  }

  /** The movement with this weight in the hand. */
  private play({ move, tracks }: Show, kg: number): Reel {
    if (this.reel?.kg === kg) return this.reel.played;
    const played = new Reel(this.rig, move, tracks, kg);
    // Another weight does not move the camera.
    if (!this.reel) this.frame = frameOf(move, (time) => played.at(time));
    this.reel = { played, kg };
    return played;
  }

  dispose() {
    this.body.dispose();
    release(this.props);
    release(this.gear.root);
    this.renderer.dispose();
  }
}

/** Frees what the graphics chip holds of these models. */
function release(group: Group) {
  group.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    child.geometry.dispose();
    for (const material of [child.material].flat()) material.dispose();
  });
}

/** Looks at the whole repetition once and finds the space it takes. */
export function frameOf(move: Move, poseAt: (time: number) => ShownPose): Frame {
  let low = 0;
  let high = 0;
  let wide = 0;
  for (let i = 0; i < 12; i++) {
    const pose = poseAt((move.duration * i) / 12);
    const points = [
      ...['headTop', 'toeL', 'toeR', 'footL', 'footR', 'handL', 'handR', 'shinL', 'shinR'].map(
        (name) => pose.bones.get(name)?.at,
      ),
      ...pose.gear.map((gear) => gear.at.clone().addScaledVector(gear.down, 0.16)),
    ];
    for (const point of points) {
      if (!point) continue;
      low = Math.min(low, point.y);
      high = Math.max(high, point.y);
      wide = Math.max(wide, Math.hypot(point.x, point.z));
    }
  }
  const tall = (high - low) / 2 + 0.08;
  return { middle: (high + low) / 2, radius: Math.max(tall, wide + 0.06, 0.6) };
}
