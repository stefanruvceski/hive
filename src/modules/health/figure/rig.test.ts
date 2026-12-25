import { cycle } from './math';
import { reviewMove } from './review';
import { braced, readTrack, Rig, turnsOf } from './rig';
import type { BodyData, Move, Tracks } from './types';
import body from '../../../../assets/figure/body.json';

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
