// Dumbbells and barbell, for days without a bell.
import { arcs, lifts, reps } from './build';
import {
  at,
  behindHead,
  bentOver,
  feet,
  freeLeft,
  type Pose,
  splitDown,
  splitFeet,
  splitUp,
  squat,
  stand,
  wings,
} from './poses';
import type { Exercise } from './types';

const db = { equipment: 'dumbbell', weights: 2 } as const;
const pair = { gear: 'dumbbell', hands: 'LR' } as const;
const bench = {
  balance: 0,
  props: [{ kind: 'bench', at: [0, 0.42, -0.36], size: [0.3, 0.09, 1.25] }],
} as const;
const inclined = {
  balance: 0,
  props: [{ kind: 'bench', at: [0, 0.42, 0.02], size: [0.32, 0.09, 0.4] }],
} as const;
const onBench: Pose = {
  hip: [0, 0.535, 0.02],
  pelvis: [-90, 0, 0],
  spine: [0, 0, 0],
  head: [4, 0, 0],
  foot: [0.26, 0.36, 12],
};
const reclined: Pose = {
  hip: [0, 0.53, 0.02],
  pelvis: [-52, 0, 0],
  spine: [0, 0, 0],
  head: [4, 0, 0],
  foot: [0.26, 0.42, 12],
};
const bent: Pose = {
  hip: [0, 0.82, -0.26],
  pelvis: [58, 0, 0],
  spine: [3, 0, 0],
  head: [-12, 0, 0],
};
const wideLow: Pose = { hand: at.chest(0.38, -0.08, 0.2), palm: -75 };
const wideTop: Pose = { hand: at.chest(0.2, -0.02, 0.585), palm: -75 };

const dumbbells: readonly Exercise[] = [
  {
    ...db,
    id: 'db-bench-press',
    name: 'Dumbbell bench press',
    level: 1,
    main: ['chest'],
    helping: ['triceps', 'front_delts', 'serratus'],
    steps: [
      'Lie on the bench with the feet flat and shoulder blades together.',
      'Lower the dumbbells beside the chest.',
      'Press them up and slightly together.',
    ],
    move: lifts({ ...onBench, ...wideLow }, { ...onBench, ...wideTop }, {}, { ...pair, ...bench }),
  },
  {
    ...db,
    id: 'db-incline-press',
    name: 'Incline dumbbell press',
    level: 1,
    main: ['chest', 'front_delts'],
    helping: ['triceps', 'serratus'],
    steps: [
      'Set the bench to about 30 to 45 degrees.',
      'Lower to the upper chest.',
      'Press straight up.',
    ],
    move: lifts(
      { ...reclined, hand: at.chest(0.36, 0, 0.2), palm: -70 },
      { ...reclined, hand: at.chest(0.2, 0.26, 0.54), palm: -70 },
      {},
      { ...pair, ...inclined },
    ),
  },
  {
    ...db,
    id: 'db-fly',
    name: 'Dumbbell fly',
    level: 2,
    main: ['chest'],
    helping: ['front_delts', 'biceps'],
    steps: [
      'Arms above the chest, palms facing each other.',
      'Open them in a wide arc with soft elbows.',
      'Squeeze them back together.',
    ],
    move: reps(
      { ...onBench, hand: at.chest(0.12, -0.02, 0.6), palm: 0 },
      { ...onBench, hand: at.chest(0.62, -0.04, 0.12), palm: 15 },
      {},
      { ...pair, ...bench },
    ),
  },
  {
    ...db,
    id: 'db-shoulder-press',
    name: 'Dumbbell shoulder press',
    level: 1,
    main: ['front_delts', 'side_delts'],
    helping: ['triceps', 'traps', 'abs'],
    steps: [
      'Dumbbells at ear height, elbows under the wrists.',
      'Press up without leaning back.',
      'Lower to ear height.',
    ],
    move: lifts(
      { ...stand, hand: at.chest(0.36, 0.08, 0.08), palm: -45, ...feet(0.16) },
      { ...stand, hand: at.reach(174, 40, 1.2), palm: -30 },
      {},
      pair,
    ),
  },
  {
    ...db,
    id: 'db-lateral-raise',
    name: 'Dumbbell lateral raise',
    level: 1,
    main: ['side_delts'],
    helping: ['traps', 'front_delts'],
    steps: ['Stand tall with soft elbows.', 'Raise the arms to shoulder height.', 'Lower slowly.'],
    move: lifts(
      { ...stand, hand: at.reach(12, 82, 0.99), palm: -30, ...feet(0.15) },
      { ...stand, hand: at.reach(84, 76, 1), palm: -45 },
      { hold: 0.4 },
      pair,
    ),
  },
  {
    ...db,
    id: 'db-rear-delt-fly',
    name: 'Rear delt fly',
    level: 1,
    main: ['rear_delts'],
    helping: ['mid_back', 'traps', 'lower_back'],
    steps: [
      'Hinge with a flat back.',
      'Open the arms to the sides, thumbs forward.',
      'Lower without swinging.',
    ],
    move: arcs(
      (up) => ({ ...bentOver, hand: wings(3 + 80 * up), palm: 50 * up, ...feet(0.16, 10) }),
      { hold: 0.4 },
      pair,
    ),
  },
  {
    ...db,
    id: 'db-row',
    name: 'Dumbbell row',
    level: 1,
    weights: 1,
    perSide: true,
    main: ['lats', 'mid_back'],
    helping: ['biceps', 'rear_delts', 'forearms'],
    steps: [
      'Lean on the front thigh with a flat back.',
      'Pull the dumbbell to the hip.',
      'Lower to a full stretch.',
    ],
    move: lifts(
      {
        hip: [0, 0.8, -0.2],
        pelvis: [58, 0, 0],
        spine: [4, 0, -4],
        head: [-11, 0, 0],
        handR: at.reach(8, 60, 1),
        handL: at.room(0.15, 0.68, 0.0),
        palmR: 0,
        palmL: -20,
        gripL: 0.4,
        footL: [0.15, 0.1, 8],
        footR: [-0.15, -0.5, -4, 0, 30],
      },
      {
        hip: [0, 0.8, -0.2],
        pelvis: [58, 0, 0],
        spine: [2, 0, 6],
        head: [-11, 0, 0],
        handR: at.chest(0.29, -0.2, 0.08),
      },
      {},
      { gear: 'dumbbell' },
    ),
  },
  {
    ...db,
    id: 'db-curl',
    name: 'Dumbbell curl',
    level: 1,
    main: ['biceps'],
    helping: ['forearms', 'front_delts'],
    steps: [
      'Elbows at the ribs, palms forward.',
      'Curl without swinging.',
      'Lower until the arms are straight.',
    ],
    move: lifts(
      { ...stand, hand: at.chest(0.3, -0.55, 0.14), palm: 65, ...feet(0.15) },
      { ...stand, hand: at.chest(0.22, -0.07, 0.25), palm: 80 },
      {},
      pair,
    ),
  },
  {
    ...db,
    id: 'db-triceps-extension',
    name: 'Overhead dumbbell extension',
    level: 1,
    weights: 1,
    perSide: true,
    main: ['triceps'],
    helping: ['front_delts', 'abs'],
    steps: [
      'One dumbbell above the head, upper arm by the ear.',
      'Lower it behind the neck.',
      'Straighten the arm.',
    ],
    move: arcs(
      (up) => ({
        ...stand,
        handR: behindHead(120 * (1 - up), 0.1 + 0.08 * up),
        palmR: 0,
        ...freeLeft,
        ...feet(0.15),
      }),
      {},
      { gear: 'dumbbell', behind: true },
    ),
  },
  {
    ...db,
    id: 'db-rdl',
    name: 'Dumbbell Romanian deadlift',
    level: 1,
    main: ['hamstrings', 'glutes'],
    helping: ['lower_back', 'forearms', 'traps'],
    steps: [
      'Dumbbells in front of the thighs.',
      'Push the hips back and slide them down the legs.',
      'Stand up when the hamstrings are tight.',
    ],
    move: reps(
      { ...stand, hand: at.reach(14, 25, 1), palm: -75, ...feet(0.13, 6) },
      {
        hip: [0, 0.86, -0.27],
        pelvis: [66, 0, 0],
        spine: [2, 0, 0],
        head: [-10, 0, 0],
        hand: at.reach(5, 10, 1),
        palm: -80,
      },
      {},
      pair,
    ),
  },
  {
    ...db,
    id: 'db-split-squat',
    name: 'Dumbbell split squat',
    level: 1,
    perSide: true,
    main: ['quads', 'glutes'],
    helping: ['hamstrings', 'adductors', 'forearms'],
    steps: [
      'Long stance, dumbbells at your sides.',
      'Drop the back knee down.',
      'Push up through the front heel.',
    ],
    move: reps(
      { ...splitUp, hand: at.side, palm: 0, ...splitFeet('L', -0.76, 46), weightR: 0.7 },
      { ...splitDown, hand: at.side, palm: 0, ...splitFeet('L', -0.76, 62) },
      {},
      pair,
    ),
  },
];

const bb = { equipment: 'barbell', weights: 1 } as const;
const long = (width: number, rest: object = {}) =>
  ({ gear: 'barbell', hold: 'wide', width, ...rest }) as const;
const onBack: Pose = { both: at.chest(0, 0.08, -0.06) };
const inFront: Pose = { both: at.chest(0, 0.1, 0.085) };

const barbells: readonly Exercise[] = [
  {
    ...bb,
    id: 'bb-back-squat',
    name: 'Back squat',
    level: 2,
    main: ['quads', 'glutes'],
    helping: ['adductors', 'lower_back', 'hamstrings', 'abs'],
    steps: [
      'Bar on the upper back, hands close and tight.',
      'Brace and sit down between the hips.',
      'Drive up with the chest leading.',
    ],
    move: reps(
      { ...stand, ...onBack, ...feet(0.19, 18), knee: 0 },
      { ...squat, hip: [0, 0.47, -0.2], pelvis: [32, 0, 0], ...onBack, knee: 6 },
      {},
      long(0.36),
    ),
  },
  {
    ...bb,
    id: 'bb-front-squat',
    name: 'Front squat',
    level: 3,
    main: ['quads'],
    helping: ['glutes', 'abs', 'mid_back', 'adductors'],
    steps: [
      'Bar on the front of the shoulders, elbows high.',
      'Sit straight down with a tall chest.',
      'Stand up without dropping the elbows.',
    ],
    move: reps(
      { ...stand, ...inFront, ...feet(0.19, 20), knee: 0 },
      { ...squat, pelvis: [20, 0, 0], ...inFront, knee: 6 },
      {},
      long(0.36, { elbowsUp: true }),
    ),
  },
  {
    ...bb,
    id: 'bb-deadlift',
    name: 'Barbell deadlift',
    level: 2,
    main: ['glutes', 'hamstrings', 'lower_back'],
    helping: ['quads', 'traps', 'forearms', 'lats'],
    steps: [
      'Bar over the middle of the feet.',
      'Hinge, grip and pull the slack out.',
      'Push the floor away; the bar stays on the legs.',
    ],
    move: lifts(
      {
        hip: [0, 0.62, -0.28],
        pelvis: [60, 0, 0],
        spine: [2, 0, 0],
        head: [-12, 0, 0],
        both: at.reach(3, 0, 0.94),
        ...feet(0.14, 8),
      },
      { ...stand, both: at.reach(11, 0, 0.94) },
      {},
      long(0.25, { hangs: true }),
    ),
  },
  {
    ...bb,
    id: 'bb-rdl',
    name: 'Barbell Romanian deadlift',
    level: 2,
    main: ['hamstrings', 'glutes'],
    helping: ['lower_back', 'forearms', 'lats', 'traps'],
    steps: [
      'Stand with the bar at your thighs.',
      'Hips back, bar along the legs to below the knee.',
      'Stand up by squeezing the glutes.',
    ],
    move: reps(
      { ...stand, both: at.reach(11, 0, 0.94), ...feet(0.13, 6) },
      {
        hip: [0, 0.86, -0.27],
        pelvis: [64, 0, 0],
        spine: [2, 0, 0],
        head: [-10, 0, 0],
        both: at.reach(3, 0, 0.94),
      },
      {},
      long(0.24, { hangs: true }),
    ),
  },
  {
    ...bb,
    id: 'bb-bench-press',
    name: 'Barbell bench press',
    level: 2,
    main: ['chest', 'triceps'],
    helping: ['front_delts', 'serratus'],
    steps: [
      'Eyes under the bar, shoulder blades together.',
      'Lower to the lower chest with the elbows at 45 degrees.',
      'Press back over the shoulders.',
    ],
    move: lifts(
      { ...onBench, both: at.chest(0, -0.14, 0.17) },
      { ...onBench, both: at.chest(0, -0.02, 0.58) },
      {},
      long(0.36, bench),
    ),
  },
  {
    ...bb,
    id: 'bb-overhead-press',
    name: 'Barbell overhead press',
    level: 2,
    main: ['front_delts', 'side_delts'],
    helping: ['triceps', 'traps', 'abs', 'serratus'],
    steps: [
      'Bar on the front of the shoulders, wrists over the elbows.',
      'Press past the face and move the head through.',
      'Lock out over the middle of the feet.',
    ],
    move: lifts(
      { ...stand, both: at.chest(0, 0.03, 0.2), ...feet(0.15) },
      { ...stand, both: at.reach(177, 0, 1.06) },
      {},
      long(0.27),
    ),
  },
  {
    ...bb,
    id: 'bb-row',
    name: 'Barbell row',
    level: 2,
    main: ['lats', 'mid_back'],
    helping: ['biceps', 'rear_delts', 'lower_back', 'forearms'],
    steps: [
      'Hinge with the bar hanging under the shoulders.',
      'Pull it to the belly button.',
      'Lower without moving the trunk.',
    ],
    move: lifts(
      { ...bent, both: at.reach(2, 0, 0.94), ...feet(0.16, 10) },
      { ...bent, both: at.chest(0, -0.32, 0.215) },
      {},
      long(0.27, { hangs: true }),
    ),
  },
  {
    ...bb,
    id: 'bb-hip-thrust',
    name: 'Barbell hip thrust',
    level: 1,
    main: ['glutes'],
    helping: ['hamstrings', 'quads', 'abs'],
    steps: [
      'Upper back on a bench, bar on the hips.',
      'Drive up until the thighs are level.',
      'Squeeze for a second.',
    ],
    move: lifts(
      {
        hip: [0, 0.22, 0],
        pelvis: [-50, 0, 0],
        spine: [6, 0, 0],
        head: [16, 0, 0],
        foot: [0.17, 0.42, 8],
        both: at.chest(0, -0.46, 0.2),
      },
      {
        hip: [0, 0.45, 0.02],
        pelvis: [-88, 0, 0],
        spine: [4, 0, 0],
        head: [34, 0, 0],
        both: at.chest(0, -0.47, 0.185),
      },
      { hold: 0.7 },
      long(0.3, {
        balance: 0,
        props: [{ kind: 'bench', at: [0, 0.38, -0.5], size: [0.9, 0.08, 0.3] }],
      }),
    ),
  },
  {
    ...bb,
    id: 'bb-curl',
    name: 'Barbell curl',
    level: 1,
    main: ['biceps'],
    helping: ['forearms', 'front_delts'],
    steps: [
      'Hold the bar at shoulder width, palms up.',
      'Curl to the chest with still elbows.',
      'Lower slowly.',
    ],
    move: lifts(
      { ...stand, both: at.chest(0, -0.5, 0.16), palm: 82, ...feet(0.15) },
      { ...stand, both: at.chest(0, -0.07, 0.27) },
      {},
      long(0.34, { under: true }),
    ),
  },
];

export const gym: readonly Exercise[] = [...dumbbells, ...barbells];
