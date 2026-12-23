import { cycle } from './math';
import { reviewMove } from './review';
import { readTrack, Rig } from './rig';
import type { BodyData, Move } from './types';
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

describe('Rig', () => {
  const tracks = rig.prepare(press);

  it('locks the arm out overhead', () => {
    const { angles, hands } = rig.pose(press, 1.5, tracks);
    expect(angles['elbowR']).toBeLessThan(15);
    expect(hands.R.grip.y).toBeGreaterThan(1.9);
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
