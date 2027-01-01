import { type InkData, type InkPicture, InkStage } from './ink';
import type { Show } from './stage';
import type { BodyData } from './types';
import body from '../../../../assets/figure/body.json';
import ink from '../../../../assets/figure/ink.json';
import { findExercise } from '../exercises/library';
import baked from '../exercises/moves.json';

const WIDTH = 120;
const HEIGHT = 160;
const stage = new InkStage(body as unknown as BodyData, ink as InkData, WIDTH, HEIGHT);

function showOf(id: string): Show {
  const exercise = findExercise(id);
  const moves = baked as unknown as Record<string, Pick<Show, 'tracks'>>;
  const moving = moves[id];
  if (!exercise || !moving) throw new Error(`no ${id}`);
  return {
    move: exercise.move,
    tracks: moving.tracks,
    main: exercise.main,
    helping: exercise.helping,
  };
}
const drawn = (id: string, show = showOf(id)) => [...stage.draw(show, 16, 32, 4)];
const share = ({ grey }: InkPicture, value: number) =>
  grey.filter((one) => one === value).length / grey.length;
/** The rows something is drawn on. */
const rows = ({ grey }: InkPicture) => {
  const used = Array.from({ length: HEIGHT }, (_, y) => y).filter((y) =>
    grey.subarray(y * WIDTH, (y + 1) * WIDTH).some((value) => value === 0),
  );
  return { top: used[0] ?? 0, bottom: used.at(-1) ?? 0 };
};

it('draws a person who squats, in the four greys of the paper', () => {
  const [standing, , down] = drawn('kb-goblet-squat');
  if (!standing || !down) throw new Error('nothing drawn');
  expect(new Set(standing.grey)).toEqual(new Set([0, 85, 170, 255]));
  // A figure on white paper, as large as the paper allows, and the head goes down with the hips.
  expect(share(standing, 255)).toBeGreaterThan(0.5);
  expect(share(standing, 255)).toBeLessThan(0.95);
  expect(rows(standing).bottom - rows(standing).top).toBeGreaterThan(HEIGHT * 0.8);
  expect(rows(down).top).toBeGreaterThan(rows(standing).top + 10);
  expect(Math.abs(rows(down).bottom - rows(standing).bottom)).toBeLessThan(4);
});

it('hatches the muscles that work', () => {
  const show = showOf('kb-goblet-squat');
  const plain = drawn('', { ...show, main: [], helping: [] })[0];
  const worked = drawn('', show)[0];
  if (!plain || !worked) throw new Error('nothing drawn');
  expect(share(worked, 0)).toBeGreaterThan(share(plain, 0) * 1.1);
});

it('draws what stands still once', () => {
  expect(drawn('bw-plank')).toHaveLength(1);
  expect(drawn('kb-shrug')).toHaveLength(4);
});

it.each(['bar-pull-up', 'bb-bench-press', 'kb-turkish-get-up', 'db-fly'])(
  'keeps %s on the paper',
  (id) => {
    for (const picture of drawn(id)) {
      expect(share(picture, 255)).toBeGreaterThan(0.4);
      expect(share(picture, 0)).toBeGreaterThan(0.02);
    }
  },
);
