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
const drawn = (id: string, turn = 32) => stage.draw(showOf(id), 16, turn);
const share = ({ grey }: InkPicture, value: number) =>
  grey.filter((one) => one === value).length / grey.length;

type Span = { from: number; to: number };
const black = ({ grey }: InkPicture, x: number, y: number) => grey[y * WIDTH + x] === 0;
/** The stretches of rows or columns with black in them: one for a figure alone, three with an arrow. */
function spans(picture: InkPicture, along: 'x' | 'y', across: Span): Span[] {
  const found: Span[] = [];
  for (let i = 0; i < (along === 'x' ? WIDTH : HEIGHT); i += 1) {
    let isInked = false;
    for (let j = across.from; j <= across.to && !isInked; j += 1) {
      isInked = along === 'x' ? black(picture, i, j) : black(picture, j, i);
    }
    const last = found.at(-1);
    if (isInked && last?.to === i - 1) last.to = i;
    else if (isInked) found.push({ from: i, to: i });
  }
  return found;
}
const columns = (picture: InkPicture) => spans(picture, 'x', { from: 0, to: HEIGHT - 1 });
const rows = (picture: InkPicture, across: Span = { from: 0, to: WIDTH - 1 }) =>
  spans(picture, 'y', across);
/** How high and how low the first and the second of two figures beside each other go. */
function beside(picture: InkPicture) {
  const [start, arrow, end, ...more] = columns(picture);
  if (!start || !arrow || !end || more.length > 0) throw new Error('not two figures');
  return [start, end].map((across) => {
    const inked = rows(picture, across);
    return { top: inked[0]?.from ?? 0, bottom: inked.at(-1)?.to ?? 0 };
  });
}

it('draws where a squat starts and where it ends, in the four greys of the paper', () => {
  const picture = drawn('kb-goblet-squat');
  expect(new Set(picture.grey)).toEqual(new Set([0, 85, 170, 255]));
  expect(share(picture, 255)).toBeGreaterThan(0.5);
  expect(share(picture, 255)).toBeLessThan(0.95);
  // The same size and the same floor for both, and the head goes down with the hips.
  const [standing, down] = beside(picture);
  if (!standing || !down) throw new Error('nothing drawn');
  expect(standing.bottom - standing.top).toBeGreaterThan(HEIGHT * 0.6);
  expect(down.top).toBeGreaterThan(standing.top + 10);
  expect(Math.abs(down.bottom - standing.bottom)).toBeLessThan(4);
});

it('hatches the muscles that work', () => {
  const show = showOf('kb-goblet-squat');
  const plain = stage.draw({ ...show, main: [], helping: [] }, 16, 32);
  expect(share(stage.draw(show, 16, 32), 0)).toBeGreaterThan(share(plain, 0) * 1.05);
});

it('draws what stands still once, and a small movement twice', () => {
  expect(columns(drawn('bw-plank'))).toHaveLength(1);
  expect(columns(drawn('kb-shrug'))).toHaveLength(3);
});

it('puts a lying figure under the other, where it is larger', () => {
  expect(rows(drawn('kb-floor-press'))).toHaveLength(3);
});

it.each(['kb-swing', 'kb-thruster', 'kb-lunge-press'])(
  'starts %s low, though the animation begins at the top',
  (id) => {
    const [start, end] = beside(drawn(id));
    expect(start?.top).toBeGreaterThan((end?.top ?? 0) + 10);
  },
);

it('looks over the shoulder that shows the weight', () => {
  // The bell of a row is in the right hand: from the left the trunk would hide it.
  expect(drawn('kb-row', 138).grey).toEqual(drawn('kb-row', -138).grey);
  expect(drawn('kb-deadlift', 138).grey).not.toEqual(drawn('kb-deadlift', -138).grey);
});

it.each(['bar-pull-up', 'bb-back-squat', 'kb-hip-thrust', 'kb-turkish-get-up', 'db-fly'])(
  'keeps %s on the paper, with all of its gear',
  (id) => {
    const picture = drawn(id);
    expect(share(picture, 255)).toBeGreaterThan(0.4);
    expect(share(picture, 0)).toBeGreaterThan(0.02);
    const across = columns(picture);
    const up = rows(picture);
    expect(across[0]?.from).toBeGreaterThan(0);
    expect(across.at(-1)?.to).toBeLessThan(WIDTH - 1);
    expect(up[0]?.from).toBeGreaterThan(0);
    expect(up.at(-1)?.to).toBeLessThan(HEIGHT - 1);
  },
);
