import { Quaternion, Vector3 } from 'three';

import { catalogExercises, inCatalog, muscleList } from './catalog';
import { exercises, findExercise } from './library';
import bakedMoves from './moves.json';
import { thumbs } from './thumbs';
import { muscles } from './types';
import body from '../../../../assets/figure/body.json';
import { reviewMove, reviewOverlaps, TOUCHING } from '../figure/review';
import { Rig } from '../figure/rig';
import { bestMoment, bestTurn } from '../figure/thumb';
import type { BodyData, Tracks } from '../figure/types';

type Baked = { steps: string[]; move: unknown; tracks: Tracks };
const moves = bakedMoves as unknown as Record<string, Baked | undefined>;
const rig = new Rig(body as unknown as BodyData);

describe('exercise library', () => {
  it('is mostly kettlebells', () => {
    const count = (equipment: string) =>
      exercises.filter((exercise) => exercise.equipment === equipment).length;
    expect(count('kettlebell')).toBeGreaterThanOrEqual(120);
    expect(count('kettlebell')).toBeGreaterThan(exercises.length / 2);
  });

  it('has unique ids and names', () => {
    expect(new Set(exercises.map(({ id }) => id)).size).toBe(exercises.length);
    expect(new Set(exercises.map(({ name }) => name)).size).toBe(exercises.length);
  });

  it.each(exercises.map((exercise) => [exercise.id, exercise] as const))(
    '%s moves like a person and is complete',
    (id, { move, main, helping, steps }) => {
      const baked = moves[id];
      expect(baked).toBeDefined();
      if (!baked) return;
      // `pnpm figure:bake` was run after the last change.
      expect(baked.move).toEqual(JSON.parse(JSON.stringify(move)));
      expect(baked.steps).toEqual(steps);
      expect(reviewMove(rig, move, baked.tracks)).toEqual([]);
      expect(thumbs[id]).toBeDefined();
      expect(inCatalog(id)).toBeDefined();
      expect(steps.length).toBeGreaterThanOrEqual(3);
      expect(main.length).toBeGreaterThan(0);
      for (const muscle of [...main, ...helping]) expect(muscles).toContain(muscle);
      expect(main.some((muscle) => helping.includes(muscle))).toBe(false);
      const times = move.keys.map(({ t }) => t);
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      expect(move.duration).toBeGreaterThan(times.at(-1) ?? 0);
    },
  );

  it.each(['kb-turkish-get-up', 'kb-half-get-up', 'kb-sit-up-overhead', 'kb-windmill'])(
    '%s keeps the arm under the bell locked all the way',
    (id) => {
      const exercise = findExercise(id);
      const tracks = moves[id]?.tracks;
      if (!exercise || !tracks) throw new Error(`no ${id}`);
      for (let i = 0; i < 40; i++) {
        const time = (exercise.move.duration * i) / 40;
        expect(rig.pose(exercise.move, time, tracks).angles['elbowR']).toBeLessThan(12);
      }
    },
  );

  // Rods and balls stand in for the skin, so this is rough: 2.2 cm on them is about 1 cm of skin.
  it('keeps bells and forearms out of the body, and bells out of each other', () => {
    // Around the outside of its own knee, the arm really presses against the leg.
    const pressing: Record<string, number> = { 'kb-figure-eight': 3.2 };
    const found = exercises.flatMap(({ id, move }) => {
      const tracks = moves[id]?.tracks;
      if (!tracks) throw new Error(`${id} is not baked`);
      return reviewOverlaps(rig, move, tracks, pressing[id] ?? TOUCHING).map(
        ({ what, deep, time }) => `${id}: ${what}, ${deep} cm at ${time.toFixed(2)} s`,
      );
    });
    expect(found).toEqual([]);
  });

  describe('like the people on photographs', () => {
    const posesOf = (id: string, count = 24) => {
      const exercise = findExercise(id);
      const tracks = moves[id]?.tracks;
      if (!exercise || !tracks) throw new Error(`no ${id}`);
      return Array.from({ length: count }, (_, i) =>
        rig.pose(exercise.move, (exercise.move.duration * i) / count, tracks),
      );
    };
    const heightOf = (pose: ReturnType<typeof posesOf>[number], bone: string) =>
      pose.bones.get(bone)?.at.y ?? 0;

    it.each(['kb-swing', 'kb-rdl', 'kb-row-double', 'kb-goblet-squat', 'bb-back-squat'])(
      '%s looks ahead and not at its feet',
      (id) => {
        for (const { bones } of posesOf(id)) {
          const turn = bones.get('head')?.turn;
          const gaze = new Vector3(0, 0, 1).applyQuaternion(turn ?? new Quaternion());
          // 33 degrees down at most, bent over as far as it goes.
          expect(gaze.y).toBeGreaterThan(-0.55);
        }
      },
    );

    it('never crosses the elbows in front of the body on a bar', () => {
      for (const id of ['bar-chin-up', 'bar-pull-up', 'bb-front-squat', 'kb-upright-row']) {
        for (const { hands } of posesOf(id)) {
          expect(hands.L.elbow.x).toBeGreaterThan(0.05);
          expect(hands.R.elbow.x).toBeLessThan(-0.05);
        }
      }
    });

    it('leads a pull to the chin with the elbows', () => {
      for (const id of ['kb-upright-row', 'kb-high-pull', 'kb-high-pull-one-arm']) {
        const top = posesOf(id).reduce((a, b) => (b.hands.R.grip.y > a.hands.R.grip.y ? b : a));
        expect(top.hands.R.elbow.y).toBeGreaterThan(top.hands.R.grip.y);
        expect(top.hands.R.grip.y).toBeGreaterThan(heightOf(top, 'chest') + 0.15);
      }
    });

    it('keeps the elbows up beside the ears while a weight goes behind the head', () => {
      for (const id of ['kb-triceps-overhead', 'db-triceps-extension']) {
        const poses = posesOf(id);
        for (const { hands } of poses) {
          expect(hands.R.elbow.y).toBeGreaterThan(hands.R.shoulder.y + 0.2);
          expect(Math.abs(hands.R.elbow.x)).toBeGreaterThan(0.1);
        }
        const lowest = poses.reduce((a, b) => (b.hands.R.grip.y < a.hands.R.grip.y ? b : a));
        expect(lowest.hands.R.grip.y).toBeLessThan(lowest.hands.R.elbow.y - 0.1);
        expect(lowest.hands.R.grip.z).toBeLessThan((lowest.bones.get('head')?.at.z ?? 0) - 0.2);
      }
    });

    it('bends the elbows back and not across the back in a bench dip', () => {
      for (const { hands } of posesOf('bw-dip-bench')) {
        expect(hands.L.elbow.x).toBeGreaterThan(0.1);
        expect(hands.R.elbow.x).toBeLessThan(-0.1);
      }
    });

    it('opens the arms like wings: soft elbows that stay as they are, bells hanging down', () => {
      for (const id of ['kb-rear-delt-raise', 'db-rear-delt-fly']) {
        for (const { angles } of posesOf(id)) {
          expect(angles['elbowR']).toBeGreaterThan(10);
          expect(angles['elbowR']).toBeLessThan(35);
        }
      }
      for (const id of ['kb-rear-delt-raise', 'kb-lateral-raise']) {
        for (const { down } of posesOf(id).flatMap(({ gear }) => gear)) {
          expect(down.y).toBeCloseTo(-1);
        }
      }
    });

    it('goes around a joint without bending and stretching on the way', () => {
      const widest = { 'kb-chest-fly': 35, 'db-fly': 35, 'kb-woodchop': 35, 'kb-front-raise': 20 };
      for (const [id, most] of Object.entries(widest)) {
        for (const { angles } of posesOf(id)) expect(angles['elbowR']).toBeLessThan(most);
      }
      for (const { angles } of posesOf('kb-rdl-single-leg')) {
        expect(angles['kneeR']).toBeLessThan(20);
      }
      const kick = posesOf('kb-triceps-kickback').map(({ angles }) => angles['elbowR'] ?? 0);
      expect(Math.max(...kick)).toBeGreaterThan(80);
      expect(Math.min(...kick)).toBeLessThan(22);
    });

    it('lets a bell hang down at the top of a raise or a curl', () => {
      for (const id of ['kb-front-raise', 'kb-curl', 'kb-curl-concentration']) {
        const top = posesOf(id).reduce((a, b) => (b.hands.R.grip.y > a.hands.R.grip.y ? b : a));
        for (const { down } of top.gear) expect(down.y).toBeLessThan(-0.85);
      }
    });

    it('stands an upside-down bell on an upright forearm', () => {
      for (const { hands, gear } of posesOf('kb-carry-bottoms-up')) {
        const { grip, elbow } = hands.R;
        expect(Math.hypot(grip.x - elbow.x, grip.z - elbow.z)).toBeLessThan(0.15);
        for (const { down } of gear) expect(down.y).toBeGreaterThan(0.9);
      }
    });

    it('takes a halo around the back of the head and not over it', () => {
      const back = posesOf('kb-halo').reduce((a, b) =>
        b.hands.R.grip.z < a.hands.R.grip.z ? b : a,
      );
      expect(back.hands.R.grip.y).toBeLessThan(heightOf(back, 'headTop') - 0.08);
    });

    it.each([
      ['kb-windmill', 'R', 'L'],
      ['kb-bent-press', 'R', 'L'],
      ['kb-windmill-low', 'L', 'R'],
    ] as const)('%s stacks the shoulders over a straight leg', (id, raised, other) => {
      const deepest = posesOf(id).reduce((a, b) =>
        heightOf(b, 'head') < heightOf(a, 'head') ? b : a,
      );
      const [top, low] = [deepest.hands[raised].shoulder, deepest.hands[other].shoulder];
      // The chest is open to the side: one shoulder is above the other, not in front of it.
      expect(top.y - low.y).toBeGreaterThan(0.3);
      expect(Math.hypot(top.x - low.x, top.z - low.z)).toBeLessThan(top.y - low.y);
      expect(deepest.angles[`knee${raised}`]).toBeLessThan(12);
      const turn = deepest.bones.get('head')?.turn ?? new Quaternion();
      expect(new Vector3(0, 0, 1).applyQuaternion(turn).y).toBeGreaterThan(0.5);
    });

    it('shows a windmill from the side its chest opens to', () => {
      const { move, main } = findExercise('kb-windmill') ?? {};
      if (!move || !main) throw new Error('no kb-windmill');
      expect(bestMoment(move, main).turn).toBeLessThan(0);
      expect(bestMoment({ ...move, seenFrom: undefined }, main).turn).toBe(bestTurn(main));
    });

    it('holds a bell in the rack at the shoulder', () => {
      const [start] = posesOf('kb-press');
      const { grip, shoulder, elbow } = start?.hands.R ?? {};
      expect((grip?.y ?? 0) - (shoulder?.y ?? 0)).toBeGreaterThan(-0.03);
      expect(elbow?.y).toBeLessThan(grip?.y ?? 0);
    });
  });

  it('keeps the light catalog in step with the library', () => {
    expect(catalogExercises.map(({ id }) => id)).toEqual(exercises.map(({ id }) => id));
    for (const { id, name } of exercises) expect(inCatalog(id)?.name).toBe(name);
  });

  it('knows the muscles of the 3D body', () => {
    expect(body.muscles).toEqual([...muscles]);
  });

  it('finds an exercise by id', () => {
    expect(findExercise('kb-swing')?.name).toBe('Two-hand swing');
    expect(findExercise('nope')).toBeUndefined();
  });

  it('writes muscles for people', () => {
    expect(muscleList(['mid_back', 'side_delts'])).toBe('Mid back, side shoulders');
  });
});
