import { cycle } from './math';
import { reviewMove } from './review';
import { bellRadius, braced, readTrack, Rig, turnsOf } from './rig';
import type { BodyData, Move, Tracks } from './types';
import body from '../../../../assets/figure/body.json';
import baked from '../exercises/moves.json';

const rig = new Rig(body as unknown as BodyData);
const press: Move = {
  duration: 3,
  keys: [
    {
      t: 0,
      hip: [0, 0.935, -0.03],
      handR: { chest: [0.115, -0.03, 0.17] },
      foot: [0.16, -0.03, 14],
    },
    { t: 1.5, handR: { reach: [179, 4, 1.3] } },
  ],
};

describe('cycle', () => {
  it('passes through every key and closes the loop', () => {
    const values = [0, 5, 1];
    expect(cycle([0, 1, 2], values, 0, 3)).toBeCloseTo(0);
    expect(cycle([0, 1, 2], values, 1, 3)).toBeCloseTo(5);
    expect(cycle([0, 1, 2], values, 2.999, 3)).toBeCloseTo(0, 1);
  });

  it('never overshoots a key', () => {
    const seen = Array.from({ length: 60 }, (_, i) => cycle([0, 1, 1.4], [0, 1, 1], i / 20, 3));
    expect(Math.max(...seen)).toBeLessThanOrEqual(1);
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(0);
  });
});

describe('readTrack', () => {
  it('goes on smoothly from the last sample to the first', () => {
    const track = [0, 90, 180, 270];
    expect(readTrack(track, 0.25)).toBeCloseTo(90);
    // A full turn: after 270 comes 360, not 0.
    expect(readTrack(track, 0.875)).toBeGreaterThan(270);
  });
});

const swing: Move = {
  duration: 1.9,
  hold: 'handle',
  balance: 0.5,
  keys: [
    { t: 0, hip: [0, 0.935, -0.03], both: { reach: [84, 0, 1.02] }, foot: [0.2, -0.03, 14] },
    { t: 0.5, hip: [0, 0.87, -0.15], pelvis: [30, 0, 0], both: { reach: [20, 0, 1] } },
    { t: 0.9, hip: [0, 0.8, -0.27], pelvis: [60, 0, 0], both: { reach: [-36, 0, 0.97] } },
    { t: 1.3, hip: [0, 0.935, -0.01], pelvis: [-3, 0, 0], both: { reach: [42, 0, 1.02] } },
  ],
};
const during = (move: Move, count = 40) =>
  Array.from({ length: count }, (_, i) => (move.duration * i) / count);

describe('braced', () => {
  it('leans the same way through keys with one stance', () => {
    expect(braced([0, 0.04, 0.1], [0, 0, 0], ['a', 'a', 'b'])).toEqual([0.02, 0.02, 0.1]);
  });

  it('never sends the hips back and forth more often than the movement does', () => {
    const hips = [0, -0.1, -0.2, -0.3];
    const shift = [0, -0.2, 0.05, 0];
    const held = braced(shift, hips, ['a', 'b', 'c', 'd']);
    expect(new Set(held).size).toBe(1);
    expect(turnsOf(hips.map((hip, i) => hip + (held[i] ?? 0)))).toBe(turnsOf(hips));
  });
});

/** Hips as high as they go: standing tall. */
const tall = press.keys.map((key) => (key.hip ? { ...key, hip: [0, 0.95, -0.03] as const } : key));

describe('Rig', () => {
  const tracks = rig.prepare(press);

  it('locks the arm out overhead', () => {
    const { angles, hands } = rig.pose(press, 1.5, tracks);
    expect(angles['elbowR']).toBeLessThan(15);
    expect(hands.R.grip.y).toBeGreaterThan(1.9);
  });

  it('keeps a hanging or swinging arm straight all the way, not only at the keys', () => {
    const worked = rig.prepare(swing);
    for (const time of during(swing)) {
      const { angles } = rig.pose(swing, time, worked);
      expect(angles['elbowL']).toBeLessThan(10);
      expect(angles['elbowR']).toBeLessThan(10);
    }
  });

  it('sets the shoulders back over the ribs, except when the hands push the floor away', () => {
    const plank: Move = {
      duration: 2,
      planted: true,
      balance: 0,
      keys: [{ t: 0, hip: [0, 0.485, -0.06], pelvis: [75, 0, 0], hand: { room: [0.2, 0, 0.55] } }],
    };
    // How far the shoulder is in front of the middle of the chest.
    const ahead = (move: Move, time: number, worked: Tracks) => {
      const { bones, hands } = rig.pose(move, time, worked);
      const chest = bones.get('chest');
      if (!chest) throw new Error('no chest');
      return hands.L.shoulder.clone().sub(chest.at).applyQuaternion(chest.turn.clone().invert()).z;
    };
    const worked = rig.prepare(swing);
    for (const time of during(swing)) expect(ahead(swing, time, worked)).toBeLessThan(0.03);
    expect(ahead(plank, 0, rig.prepare(plank))).toBeGreaterThan(0.045);
  });

  it('moves the hips of a swing back once and forward once', () => {
    const worked = rig.prepare(swing);
    const path = during(swing).map(
      (time) => rig.pose(swing, time, worked).bones.get('pelvis')?.at.z ?? 0,
    );
    expect(turnsOf(path)).toBe(2);
    expect(Math.max(...path) - Math.min(...path)).toBeGreaterThan(0.15);
  });

  it('holds the body still while only the arm works', () => {
    const at = during(press).map((time) => rig.pose(press, time, tracks).bones.get('pelvis')?.at);
    for (const axis of ['x', 'y', 'z'] as const) {
      const path = at.map((point) => point?.[axis] ?? 0);
      expect(Math.max(...path) - Math.min(...path)).toBeLessThan(0.001);
    }
  });

  it('leaves the hand empty without a weight', () => {
    expect(rig.pose(press, 0, tracks, 16).gear).toHaveLength(1);
    expect(rig.pose(press, 0, tracks, 0).gear).toHaveLength(0);
  });

  it('keeps the elbow under the bell in the rack', () => {
    const { hands } = rig.pose(press, 0, tracks);
    expect(hands.R.elbow.y).toBeLessThan(hands.R.grip.y);
  });

  it('raises the shoulder blade with the arm', () => {
    const low = rig.pose(press, 0, tracks).hands.R.shoulder.y;
    const high = rig.pose(press, 1.5, tracks).hands.R.shoulder.y;
    expect(high - low).toBeGreaterThan(0.02);
  });

  it('keeps the body and the bell over the feet', () => {
    const off = rig.offBalance(rig.pose(press, 1.5, tracks, 16));
    expect(Math.hypot(off.x, off.z)).toBeLessThan(0.05);
  });

  it('does not slide the feet', () => {
    const feet = [0, 0.7, 1.5].map(
      (time) => rig.pose(press, time, tracks).bones.get('footL')?.at.x,
    );
    expect(new Set(feet.map((x) => x?.toFixed(3))).size).toBe(1);
  });

  it.each([12, 16, 32])('lets a bell of %i kg rest on the forearm, not in it', (kg) => {
    for (const time of during(press)) {
      const { gear, hands } = rig.pose(press, time, tracks, kg);
      const [bell] = gear;
      if (!bell) throw new Error('no bell');
      const { elbow, wrist } = hands.R;
      const radius = bellRadius(kg);
      const ball = bell.at.clone().addScaledVector(bell.down, radius + 0.062);
      const arm = elbow.clone().sub(wrist);
      const along = Math.min(1, Math.max(0, ball.clone().sub(wrist).dot(arm) / arm.lengthSq()));
      const near = ball.distanceTo(wrist.clone().addScaledVector(arm, along));
      expect(near).toBeGreaterThan(radius);
    }
  });

  it('keeps both knees over the toes in a squat with the weight on one side', () => {
    const squat: Move = {
      duration: 3,
      keys: [
        {
          t: 0,
          hip: [0, 0.95, -0.03],
          foot: [0.19, -0.03, 20],
          handR: { chest: [0.115, -0.03, 0.17] },
        },
        { t: 1.5, hip: [0, 0.455, -0.195], pelvis: [24, 0, 0] },
      ],
    };
    const { bones } = rig.pose(squat, 1.5, rig.prepare(squat));
    for (const side of ['L', 'R'] as const) {
      const [knee, ankle, toe] = ['shin', 'foot', 'toe'].map((name) => bones.get(name + side)?.at);
      if (!knee || !ankle || !toe) throw new Error('no leg');
      const outward = side === 'L' ? 1 : -1;
      const foot = toe.clone().sub(ankle).setY(0).normalize();
      const leg = knee.clone().sub(ankle);
      // To the inside of the line through heel and toes, in metres.
      expect((foot.x * leg.z - foot.z * leg.x) * outward).toBeLessThan(0.02);
    }
  });

  it('stands with both knees locked, also when the hips shift under a weight', () => {
    const { angles } = rig.pose({ ...press, keys: tall }, 0, rig.prepare({ ...press, keys: tall }));
    expect(angles['kneeL']).toBeLessThan(10);
    expect(angles['kneeR']).toBeLessThan(10);
  });

  it('never snaps a joint from one picture to the next', () => {
    const moves = baked as unknown as Record<string, { move: Move; tracks: Tracks }>;
    for (const id of ['kb-clean', 'kb-swing', 'bw-bicycle', 'kb-dead-bug', 'kb-burpee']) {
      const { move, tracks: worked } = moves[id] ?? { move: press, tracks };
      const at = (step: number) => rig.pose(move, step / 240, worked).bones;
      let [before, now] = [at(0), at(1)];
      let worst = 0;
      for (let step = 2; step < move.duration * 240; step++) {
        const after = at(step);
        for (const [name, bone] of now) {
          const [a, c] = [before.get(name)?.at, after.get(name)?.at];
          if (!a || !c) throw new Error(`no ${name}`);
          worst = Math.max(worst, a.clone().add(c).addScaledVector(bone.at, -2).length());
        }
        [before, now] = [now, after];
      }
      expect({ id, snaps: worst > 0.009 }).toEqual({ id, snaps: false });
    }
  });

  it('lays an empty arm on the floor and not into it', () => {
    const lying: Move = {
      duration: 2,
      balance: 0,
      gear: 'none',
      hands: '',
      keys: [
        {
          t: 0,
          hip: [0, 0.115, 0],
          pelvis: [-90, 0, 0],
          foot: [0.15, 0.44, 4],
          hand: { room: [0.42, 0.05, -0.04] },
        },
      ],
    };
    const { hands } = rig.pose(lying, 0, rig.prepare(lying));
    expect(hands.L.elbow.y).toBeGreaterThan(0.03);
    expect(hands.R.elbow.y).toBeGreaterThan(0.03);
  });

  it('leaves a bell where the hand let it go', () => {
    const drag: Move = {
      duration: 2,
      balance: 0,
      keys: [
        { t: 0, passed: [0.2, 0.235, 0.3], handR: { room: [0.3, 0.05, 0.4] } },
        { t: 1, passed: [0.2, 0.235, 0.3], handR: { room: [0, 0.235, 0.3] } },
      ],
    };
    const worked = rig.prepare(drag);
    for (const time of [0, 0.5, 1]) {
      const { gear } = rig.pose(drag, time, worked);
      expect(gear).toHaveLength(1);
      expect(gear[0]?.at.toArray()).toEqual([0.2, 0.235, 0.3]);
      expect(gear[0]?.down.y).toBe(-1);
    }
  });

  it('shrugs with the shoulders, not with the elbows', () => {
    const shrug: Move = {
      duration: 2,
      hangs: true,
      keys: [
        { t: 0, hip: [0, 0.95, -0.03], handR: { reach: [8, 85, 1] }, shrug: 0 },
        { t: 1, shrug: 22 },
      ],
    };
    const worked = rig.prepare(shrug);
    const [low, high] = [0, 1].map((time) => rig.pose(shrug, time, worked));
    expect((high?.hands.R.shoulder.y ?? 0) - (low?.hands.R.shoulder.y ?? 0)).toBeGreaterThan(0.03);
    expect(high?.angles['elbowR']).toBeLessThan(10);
  });

  it('reports a joint that bends too far', () => {
    const wrong: Move = {
      duration: 2,
      balance: 0,
      keys: [{ t: 0, hip: [0, 0.935, -0.03], spine: [140, 0, 0] }],
    };
    const joints = reviewMove(rig, wrong, rig.prepare(wrong)).map(({ joint }) => joint);
    expect(joints).toContain('lumbar');
  });
});
