import { Quaternion, Vector3 } from 'three';

import { catalogExercises, inCatalog, muscleList } from './catalog';
import { exercises, findExercise } from './library';
import bakedMoves from './moves.json';
import { thumbs } from './thumbs';
import { muscles } from './types';
import body from '../../../../assets/figure/body.json';
import { reviewMove, reviewOverlaps, TOUCHING } from '../figure/review';
import { Rig } from '../figure/rig';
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
