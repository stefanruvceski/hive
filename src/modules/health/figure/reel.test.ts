import { Vector3 } from 'three';

import { Reel } from './reel';
import { Rig } from './rig';
import type { BodyData, Move, Tracks } from './types';
import body from '../../../../assets/figure/body.json';
import baked from '../exercises/moves.json';

const moves = baked as unknown as Record<string, { move: Move; tracks: Tracks }>;

function played(id: string) {
  const found = moves[id];
  if (!found) throw new Error(`no ${id}`);
  const rig = new Rig(body as unknown as BodyData);
  return { rig, ...found, reel: new Reel(rig, found.move, found.tracks, 24) };
}

it('shows what the rig would show, also between its own steps and past the end', () => {
  const { rig, move, tracks, reel } = played('kb-snatch');
  for (let i = 0; i < 40; i++) {
    const time = 0.913 + (move.duration * i) / 37;
    const real = rig.pose(move, time, tracks, 24);
    const shown = reel.at(time);
    for (const [name, { at, turn }] of real.bones) {
      const bone = shown.bones.get(name);
      expect(bone?.at.distanceTo(at)).toBeLessThan(0.005);
      expect(bone?.turn.angleTo(turn)).toBeLessThan(0.05);
    }
    expect(shown.gear[0]?.at.distanceTo(real.gear[0]?.at ?? new Vector3(9, 9, 9))).toBeLessThan(
      0.005,
    );
    expect(shown.gear[0]?.kg).toBe(24);
    expect(shown.effort).toBeCloseTo(real.effort, 1);
  }
});

it('works a repetition out once, however often it is played', () => {
  const { rig, move, reel } = played('kb-swing');
  const pose = jest.spyOn(rig, 'pose');
  const play = () => {
    for (let time = 0; time < move.duration; time += 1 / 60) reel.at(time);
  };
  play();
  play();
  const once = pose.mock.calls.length;
  expect(once).toBeLessThanOrEqual(Math.ceil(move.duration * 60));
  for (let i = 0; i < 20; i++) play();
  expect(pose).toHaveBeenCalledTimes(once);
});

it('leaves the hand empty when there is no weight', () => {
  const { rig, move, tracks } = played('kb-press');
  expect(new Reel(rig, move, tracks, 0).at(1).gear).toHaveLength(0);
});
