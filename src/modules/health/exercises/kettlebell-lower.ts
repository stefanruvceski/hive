// Kettlebell: swings, hinges, squats, lunges, hips and calves.
import { arcs, bothSides, holds, lifts, reps, sequence, swingWith } from './build';
import {
  at,
  bridge,
  feet,
  freeLeft,
  type Pose,
  hinge,
  legBehind,
  lie,
  pickUp,
  racks,
  rackR,
  splitDown,
  splitFeet,
  splitUp,
  squat,
  stand,
  topR,
} from './poses';
import type { Exercise } from './types';

const base = { equipment: 'kettlebell', weights: 1 } as const;

const twoHands = {
  back: { both: at.reach(-30, 0, 0.97), swing: 22 },
  low: { both: at.reach(2, 0, 1), swing: 0 },
  mid: { both: at.reach(42, 0, 1.02), swing: -6 },
  top: { both: at.reach(84, 0, 1.02), swing: -6 },
} satisfies Record<string, Pose>;
const rightHand = {
  back: { handR: at.reach(-32, 33, 1), palmR: -80, swingR: 20 },
  low: { handR: at.reach(2, -60, 1), palmR: -75, swingR: 0 },
  mid: { handR: at.reach(42, -12, 1.03), palmR: -75, swingR: -6 },
  top: { handR: at.reach(84, -8, 1.03), palmR: -75, swingR: -6, ...freeLeft },
} satisfies Record<string, Pose>;
const leftHand = {
  back: { handL: at.reach(-32, 33, 1), palmL: -80, swingL: 20 },
  low: { handL: at.reach(2, -60, 1), palmL: -75, swingL: 0 },
  mid: { handL: at.reach(42, -12, 1.03), palmL: -75, swingL: -6 },
  top: { handL: at.reach(84, -8, 1.03), palmL: -75, swingL: -6 },
} satisfies Record<string, Pose>;
const hands = {
  // Side by side: two bells do not fit through one another.
  back: { hand: at.reach(-29, 15, 1), palm: -80, swing: 18 },
  low: { ...rightHand.low, ...leftHand.low },
  mid: { ...rightHand.mid, ...leftHand.mid },
  top: { ...rightHand.top, ...leftHand.top },
} satisfies Record<string, Pose>;

const swingMain = {
  main: ['glutes', 'hamstrings'],
  helping: ['lower_back', 'quads', 'abs', 'front_delts', 'forearms'],
} as const;

const goblet: Pose = { both: at.goblet };
/** At arm's length in front of the thighs, not in them. */
const hang: Pose = { both: at.reach(23, 0, 0.98), swing: 0 };
const sides: Pose = { hand: at.side, palm: 0, swing: 0 };
const suitcase: Pose = { handR: at.side, palmR: 0, swingR: 0, ...freeLeft };
const straightDown: Pose = { hand: at.reach(8, 80, 1), palm: -20, swing: 0 };
const wide = feet(0.35, 28);
/** Deadlift bottoms: the bell stands on the floor. */
const floorTwo: Pose = { ...pickUp, both: at.reach(4, 0, 0.93) };

const swings: readonly Exercise[] = [
  {
    ...base,
    id: 'kb-swing',
    name: 'Two-hand swing',
    level: 1,
    ...swingMain,
    steps: [
      'Stand an arm’s length behind the bell, hinge and grip it with both hands.',
      'Hike it high between your thighs, forearms against your hips.',
      'Snap your hips straight and let the bell float to chest height. The arms only guide it.',
      'Wait for it to fall, then fold at the hips at the last moment.',
    ],
    move: swingWith(twoHands, { hold: 'handle' }),
  },
  {
    ...base,
    id: 'kb-swing-one-arm',
    name: 'One-arm swing',
    level: 2,
    perSide: true,
    ...swingMain,
    helping: ['obliques', 'lower_back', 'abs', 'forearms', 'rear_delts'],
    steps: [
      'Swing with one hand, thumb turned slightly back at the bottom.',
      'Keep both shoulders level; the free arm moves with the other one.',
      'Squeeze glutes and stomach at the top so the bell does not turn you.',
    ],
    move: swingWith(rightHand, {}),
  },
  {
    ...base,
    id: 'kb-swing-american',
    name: 'Overhead swing',
    level: 3,
    ...swingMain,
    helping: ['front_delts', 'side_delts', 'traps', 'abs', 'lower_back'],
    steps: [
      'Start as in the two-hand swing, only with a stronger hip snap.',
      'Guide the bell all the way up until the arms are by your ears.',
      'Keep the ribs down. If your back arches, stop at chest height instead.',
    ],
    move: swingWith(
      {
        ...twoHands,
        top: { both: at.reach(168, 0, 1.12), swing: 0 },
        mid: { both: at.reach(56, 0, 1.03), swing: 0 },
      },
      { hold: 'handle' },
    ),
  },
  {
    ...base,
    id: 'kb-swing-double',
    name: 'Double swing',
    level: 3,
    ...swingMain,
    weights: 2,
    steps: [
      'Stand wider so that two bells pass between your knees.',
      'Hike both at once and drive with the hips.',
      'Let them float to chest height side by side, then fold again.',
    ],
    move: swingWith(hands, { hands: 'LR' }, feet(0.33, 22)),
  },
  {
    ...base,
    id: 'kb-swing-staggered',
    name: 'Staggered swing',
    level: 2,
    perSide: true,
    ...swingMain,
    helping: ['adductors', 'lower_back', 'abs', 'quads', 'forearms'],
    steps: [
      'Put one foot half a step behind the other, heel light.',
      'Swing with two hands; most of the work goes into the front hip.',
      'Do all reps, then change feet.',
    ],
    move: swingWith(
      twoHands,
      { hold: 'handle' },
      {
        footL: [0.26, 0.06, 20],
        footR: [-0.26, -0.18, -22, 0, 8],
      },
    ),
  },
  {
    ...base,
    id: 'kb-swing-dead-stop',
    name: 'Dead-stop swing',
    level: 1,
    ...swingMain,
    steps: [
      'Set the bell on the floor in front of you between reps.',
      'Take the slack out of your arms, hike it back and swing once.',
      'Guide it down to the floor again. Every rep starts from zero.',
    ],
    move: sequence(
      [
        [0, { ...pickUp, both: at.reach(18, 0, 1), swing: -14, ...feet(0.25, 22) }, 0.5],
        [0.45, { ...pickUp, both: at.reach(18, 0, 1), swing: -14 }, 0.6],
        [0.4, { ...hinge, ...twoHands.back }, 0.85],
        [
          0.24,
          { hip: [0, 0.845, -0.18], pelvis: [42, 0, 0], head: [-8, 0, 0], ...twoHands.low },
          1,
        ],
        [0.22, { ...stand, ...twoHands.mid }, 1],
        [0.5, { ...stand, ...twoHands.top }, 0.5],
        [0.42, { hip: [0, 0.905, -0.07], pelvis: [14, 0, 0], ...twoHands.mid }, 0.3],
        [
          0.24,
          { hip: [0, 0.845, -0.2], pelvis: [42, 0, 0], head: [-8, 0, 0], ...twoHands.low },
          0.5,
        ],
        [0.24, { ...hinge, ...twoHands.back }, 0.6],
      ],
      0.6,
      { hold: 'handle', balance: 0.6 },
    ),
  },
];

const hinges: readonly Exercise[] = [
  {
    ...base,
    id: 'kb-deadlift',
    name: 'Deadlift',
    level: 1,
    main: ['glutes', 'hamstrings'],
    helping: ['lower_back', 'quads', 'traps', 'forearms'],
    steps: [
      'Stand over the bell, ankles beside the handle.',
      'Push the hips back, bend the knees a little and grip with both hands.',
      'Press the floor away and stand tall. Lower it the same way.',
    ],
    move: lifts(
      { ...floorTwo, ...feet(0.19) },
      { ...stand, ...hang },
      {},
      { hold: 'handle', hangs: true },
    ),
  },
  {
    ...base,
    id: 'kb-deadlift-sumo',
    name: 'Sumo deadlift',
    level: 1,
    main: ['glutes', 'adductors', 'quads'],
    helping: ['hamstrings', 'lower_back', 'traps', 'forearms'],
    steps: [
      'Take a wide stance, toes out, the bell between your feet.',
      'Sit down with the chest up and grip with both hands.',
      'Push the knees out and stand up.',
    ],
    move: lifts(
      {
        hip: [0, 0.52, -0.2],
        pelvis: [36, 0, 0],
        spine: [2, 0, 0],
        head: [-10, 0, 0],
        ...wide,
        both: at.reach(2, 0, 0.95),
      },
      { ...stand, ...hang },
      {},
      { hold: 'handle', hangs: true },
    ),
  },
  {
    ...base,
    id: 'kb-deadlift-suitcase',
    name: 'Suitcase deadlift',
    level: 1,
    perSide: true,
    main: ['glutes', 'obliques'],
    helping: ['hamstrings', 'quads', 'lower_back', 'forearms', 'traps'],
    steps: [
      'Put the bell beside one foot.',
      'Hinge and grip it without leaning toward it.',
      'Stand up with level shoulders, as if carrying a suitcase.',
    ],
    move: lifts(
      { ...pickUp, handR: at.reach(18, 85, 1), palmR: 0, ...freeLeft, ...feet(0.12, 8) },
      { ...stand, ...suitcase },
      {},
      { hangs: true },
    ),
  },
  {
    ...base,
    id: 'kb-deadlift-double',
    name: 'Double deadlift',
    level: 2,
    weights: 2,
    main: ['glutes', 'hamstrings'],
    helping: ['quads', 'lower_back', 'traps', 'forearms'],
    steps: [
      'One bell beside each foot.',
      'Hinge, grip both and pull the shoulders down.',
      'Stand up by pushing through the whole foot.',
    ],
    move: lifts(
      { ...pickUp, hand: at.reach(10, 80, 1), palm: 0, ...feet(0.13, 8) },
      { ...stand, ...sides },
      {},
      { hands: 'LR', hangs: true },
    ),
  },
  {
    ...base,
    id: 'kb-rdl',
    name: 'Romanian deadlift',
    level: 1,
    weights: 2,
    main: ['hamstrings', 'glutes'],
    helping: ['lower_back', 'forearms', 'traps'],
    steps: [
      'Stand tall with a bell in each hand.',
      'Push the hips back, knees almost still, bells close to the legs.',
      'Stop when the hamstrings are tight, then stand up.',
    ],
    move: reps(
      { ...stand, ...straightDown, ...feet(0.13, 6) },
      {
        hip: [0, 0.86, -0.27],
        pelvis: [66, 0, 0],
        spine: [2, 0, 0],
        head: [-10, 0, 0],
        hand: at.reach(3, 20, 1),
        palm: -60,
      },
      {},
      { hands: 'LR', hangs: true },
    ),
  },
  {
    ...base,
    id: 'kb-rdl-single-leg',
    name: 'Single-leg deadlift',
    level: 2,
    perSide: true,
    main: ['hamstrings', 'glutes'],
    helping: ['abductors', 'lower_back', 'obliques', 'calves', 'forearms'],
    steps: [
      'Hold the bell in the right hand and stand on the left leg.',
      'Tip forward from the hip while the right leg goes straight back.',
      'Hips stay level. Come up by squeezing the glute of the standing leg.',
    ],
    move: arcs(
      (down) => {
        const hip = [0, 0.95 - 0.06 * down, -0.03 - 0.1 * down] as const;
        return {
          hip,
          pelvis: [74 * down, 0, 0],
          spine: [2 * down, 0, 0],
          head: [-11 * down, 0, 0],
          handR: at.reach(11 - 8 * down, 65 - 105 * down, 1),
          palmR: -20 - 20 * down,
          ...freeLeft,
          handL: at.reach(12 + 18 * down, 58 + 12 * down, 0.96),
          footL: [0.05, -0.03, 4],
          footR: legBehind(hip, 6 + 72 * down, -0.1),
          weightR: 0,
        };
      },
      { down: 1.4, hold: 0.25, up: 1.05, rest: 0.5 },
      { hangs: true },
    ),
  },
  {
    ...base,
    id: 'kb-rdl-b-stance',
    name: 'B-stance deadlift',
    level: 1,
    perSide: true,
    main: ['hamstrings', 'glutes'],
    helping: ['lower_back', 'abductors', 'forearms'],
    steps: [
      'Put the toes of one foot level with the heel of the other.',
      'Hinge over the front leg; the back foot only balances.',
      'Stand up through the front heel.',
    ],
    move: reps(
      {
        ...stand,
        ...hang,
        both: at.reach(22, 0, 0.98),
        footL: [0.11, 0.04, 6],
        footR: [-0.13, -0.2, -8, 0, 22],
        weightR: 0.25,
      },
      {
        hip: [0, 0.83, -0.27],
        pelvis: [62, 0, 0],
        spine: [2, 0, 0],
        head: [-11, 0, 0],
        both: at.reach(10, 0, 1),
        weightR: 0.25,
      },
      {},
      { hold: 'handle', hangs: true },
    ),
  },
  {
    ...base,
    id: 'kb-good-morning',
    name: 'Good morning',
    level: 2,
    main: ['hamstrings', 'lower_back'],
    helping: ['glutes', 'abs'],
    steps: [
      'Hold the bell against your chest by the horns.',
      'Push the hips back with a long, flat back.',
      'Come up as soon as the hamstrings are tight.',
    ],
    move: reps(
      { ...stand, ...goblet, ...feet(0.15, 8) },
      { hip: [0, 0.87, -0.26], pelvis: [58, 0, 0], spine: [0, 0, 0], head: [-7, 0, 0], ...goblet },
      { down: 1.7 },
      { hold: 'horns' },
    ),
  },
];

const squatMain = {
  main: ['quads', 'glutes'],
  helping: ['adductors', 'abs', 'lower_back'],
} as const;

const squats: readonly Exercise[] = [
  {
    ...base,
    id: 'kb-goblet-squat',
    name: 'Goblet squat',
    level: 1,
    ...squatMain,
    helping: ['adductors', 'abs', 'biceps', 'lower_back'],
    steps: [
      'Hold the bell by the horns against your chest, elbows down.',
      'Sit between your knees; elbows pass inside them.',
      'Keep the chest up and stand through the whole foot.',
    ],
    move: reps(
      { ...stand, ...goblet, ...feet(0.19, 22), knee: 0 },
      { ...squat, both: at.chest(0, -0.03, 0.245), knee: 6 },
      {},
      { hold: 'horns' },
    ),
  },
  {
    ...base,
    id: 'kb-goblet-squat-pause',
    name: 'Paused goblet squat',
    level: 1,
    ...squatMain,
    steps: [
      'Squat with the bell at your chest.',
      'Stay at the bottom for three seconds without relaxing.',
      'Stand up without bouncing.',
    ],
    move: reps(
      { ...stand, ...goblet, ...feet(0.19, 22), knee: 0 },
      { ...squat, both: at.chest(0, -0.03, 0.245), knee: 6 },
      { hold: 2.2 },
      { hold: 'horns' },
    ),
  },
  {
    ...base,
    id: 'kb-front-squat',
    name: 'Rack squat',
    level: 2,
    perSide: true,
    ...squatMain,
    helping: ['adductors', 'obliques', 'abs', 'lower_back'],
    steps: [
      'Clean one bell to the rack, fist by the collarbone.',
      'Squat without letting the weight pull you to the side.',
      'Do all reps, then change hands.',
    ],
    move: reps(
      { ...stand, ...rackR, ...freeLeft, ...feet(0.19, 20), knee: 0 },
      { ...squat, ...rackR, handL: at.reach(70, 30, 0.9), knee: 6 },
    ),
  },
  {
    ...base,
    id: 'kb-front-squat-double',
    name: 'Double front squat',
    level: 2,
    ...squatMain,
    weights: 2,
    steps: [
      'Clean two bells to the rack, elbows close to the ribs.',
      'Breathe in, brace and sit down between your heels.',
      'Drive up with the chest and hips together.',
    ],
    move: reps(
      { ...stand, ...racks, ...feet(0.2, 20), knee: 0 },
      { ...squat, ...racks, knee: 6 },
      {},
      { hands: 'LR' },
    ),
  },
  {
    ...base,
    id: 'kb-overhead-squat',
    name: 'Overhead squat',
    level: 3,
    perSide: true,
    ...squatMain,
    helping: ['side_delts', 'traps', 'obliques', 'adductors', 'lower_back'],
    steps: [
      'Press one bell to lockout and keep your eyes forward.',
      'Squat slowly with the arm straight above the shoulder.',
      'The free arm goes out for balance.',
    ],
    move: reps(
      { ...stand, ...topR, ...freeLeft, ...feet(0.21, 24), knee: 0 },
      {
        ...squat,
        hip: [0, 0.52, -0.2],
        pelvis: [22, 0, 0],
        ...topR,
        handL: at.reach(82, 40, 0.98),
        knee: 8,
      },
      { down: 1.8 },
    ),
  },
  {
    ...base,
    id: 'kb-sumo-squat',
    name: 'Sumo squat',
    level: 1,
    main: ['adductors', 'glutes', 'quads'],
    helping: ['abs', 'lower_back'],
    steps: [
      'Stand wide with toes out, the bell hanging from straight arms.',
      'Sit straight down, knees over the toes.',
      'Squeeze the inner thighs on the way up.',
    ],
    move: reps(
      { ...stand, ...hang, ...wide },
      {
        hip: [0, 0.54, -0.14],
        pelvis: [16, 0, 0],
        spine: [2, 0, 0],
        head: [-8, 0, 0],
        both: at.reach(8, 0, 0.98),
      },
      {},
      { hold: 'handle', hangs: true },
    ),
  },
  {
    ...base,
    id: 'kb-cossack-squat',
    name: 'Cossack squat',
    level: 3,
    perSide: true,
    main: ['adductors', 'quads', 'glutes'],
    helping: ['hamstrings', 'abductors', 'abs'],
    steps: [
      'Hold the bell at your chest in a very wide stance.',
      'Sit over one leg while the other stays straight, toes up.',
      'Push back to the middle and go to the other side.',
    ],
    move: bothSides(
      {
        hip: [0, 0.8, -0.05],
        pelvis: [6, 0, 0],
        spine: [0, 0, 0],
        ...goblet,
        foot: [0.55, -0.03, 12],
      },
      {
        hip: [0.3, 0.44, -0.17],
        pelvis: [26, -9, 0],
        spine: [0, 8, 0],
        head: [-7, 0, 0],
        ...goblet,
      },
      {
        hip: [-0.3, 0.44, -0.17],
        pelvis: [26, 9, 0],
        spine: [0, -8, 0],
        head: [-7, 0, 0],
        ...goblet,
      },
      1.35,
      { hold: 'horns', balance: 0 },
    ),
  },
  {
    ...base,
    id: 'kb-pistol-squat',
    name: 'Pistol squat',
    level: 3,
    perSide: true,
    ...squatMain,
    helping: ['adductors', 'abductors', 'calves', 'abs'],
    steps: [
      'Hold a light bell in front of you; it helps the balance.',
      'Sit down on one leg while the other stays straight in front.',
      'Stand up without putting it down.',
    ],
    move: reps(
      {
        ...stand,
        both: at.chest(0, -0.04, 0.27),
        footL: [0.05, -0.03, 6],
        footR: [-0.1, 0.12, -4, 0.05, 0],
        weightR: 0,
      },
      {
        hip: [0.01, 0.38, -0.2],
        pelvis: [28, 0, 0],
        spine: [14, 0, 0],
        head: [-9, 0, 0],
        both: at.chest(0, 0.18, 0.48),
        footR: [-0.11, 0.56, -4, 0.2, -24],
        weightR: 0,
      },
      { down: 1.8 },
      { hold: 'horns' },
    ),
  },
  {
    ...base,
    id: 'kb-box-squat',
    name: 'Box squat',
    level: 1,
    ...squatMain,
    steps: [
      'Stand in front of a box or bench with the bell at your chest.',
      'Push the hips back until you sit down softly.',
      'Stay tight and stand up without rocking.',
    ],
    move: reps(
      { ...stand, ...goblet, ...feet(0.2, 18, 0.05), knee: 0 },
      {
        hip: [0, 0.54, -0.25],
        pelvis: [26, 0, 0],
        spine: [2, 0, 0],
        head: [-7, 0, 0],
        ...goblet,
        knee: 4,
      },
      { hold: 0.6 },
      {
        hold: 'horns',
        balance: 0.6,
        props: [{ kind: 'box', at: [0, 0.42, -0.36], size: [0.5, 0.42, 0.36] }],
      },
    ),
  },
  {
    ...base,
    id: 'kb-squat-hold',
    name: 'Goblet squat hold',
    level: 1,
    timed: true,
    main: ['quads', 'adductors'],
    helping: ['glutes', 'abs', 'lower_back'],
    steps: [
      'Sit into the bottom of a goblet squat.',
      'Push the knees out with your elbows and make yourself tall.',
      'Breathe slowly for the whole time.',
    ],
    move: holds({ ...squat, ...goblet, ...feet(0.21, 24), knee: 8 }, { hold: 'horns' }),
  },
];

const lungeMain = {
  main: ['quads', 'glutes'],
  helping: ['hamstrings', 'adductors', 'calves', 'abs'],
} as const;
const together: Pose = { footL: [0.09, -0.03, 6], footR: [-0.09, -0.03, -6], weightR: 1 };

/** Step back with the right leg, hands as given. The left leg carries the body the whole time. */
const reverseLunge = (hold: Pose, rest: Parameters<typeof sequence>[2] = {}) => {
  const tall: Pose = { ...stand, hip: [0, 0.95, -0.05] };
  const down: Pose = { ...splitDown, hip: [0.045, 0.53, -0.36] };
  return sequence(
    [
      [0, { ...tall, ...hold, ...together }, 0.35],
      [
        0.55,
        {
          hip: [0.05, 0.92, -0.07],
          pelvis: [4, 0, 0],
          ...hold,
          footR: [-0.1, -0.42, -4, 0.07, 28],
        },
        0.5,
      ],
      [
        0.5,
        {
          hip: [0.045, 0.74, -0.26],
          pelvis: [8, 0, 0],
          ...hold,
          footR: [-0.11, -0.76, 0, 0, 52],
          weightR: 0.6,
        },
        0.8,
      ],
      [0.45, { ...down, ...hold, ...splitFeet(), weightR: 0.6 }, 1],
      [0.2, { ...down, ...hold }, 1],
      [
        0.5,
        { hip: [0.045, 0.74, -0.25], pelvis: [8, 0, 0], ...hold, footR: [-0.11, -0.76, 0, 0, 52] },
        1,
      ],
      [
        0.45,
        { hip: [0.05, 0.92, -0.07], pelvis: [3, 0, 0], ...hold, footR: [-0.1, -0.4, -4, 0.08, 28] },
        0.6,
      ],
      [0.45, { ...tall, ...hold, ...together }, 0.35],
    ],
    0.3,
    { balance: 0, ...rest },
  );
};
/** Feet stay where they are. */
const splitSquat = (hold: Pose, rest: Parameters<typeof reps>[3] = {}) =>
  reps(
    { ...splitUp, ...hold, ...splitFeet('L', -0.76, 46), weightR: 0.7 },
    { ...splitDown, ...hold, ...splitFeet('L', -0.76, 62) },
    {},
    rest,
  );

// A step to the left; the right leg stays long all the way.
const sideStep: Pose = { hip: [0.18, 0.9, -0.06], pelvis: [8, 0, 0], head: [0, 0, 0] };
const sideLanding: Pose = { hip: [0.42, 0.8, -0.11], pelvis: [18, 0, 0], head: [-4, 0, 0] };
const sideDown: Pose = { hip: [0.65, 0.59, -0.18], pelvis: [30, 0, 0], head: [-8, 0, 0] };

// A bell that goes under the front thigh, from hand to hand.
const under: Pose = { hip: [0, 0.57, -0.4], pelvis: [46, 0, 0], spine: [16, 0, 0], palm: -80 };
const bellRight: Pose = {
  passed: [-0.24, 0.33, 0.08],
  handR: at.room(0.24, 0.33, 0.08),
  gripR: 1,
};
const bellLeft: Pose = { passed: [0.36, 0.33, -0.06], handL: at.room(0.36, 0.33, -0.06), gripL: 1 };
const bellBelow: Pose = {
  passed: [0.1, 0.26, -0.19],
  handL: at.room(0.14, 0.26, -0.19),
  handR: at.room(-0.06, 0.26, -0.19),
  grip: 1,
};
const nearLeft: Pose = { handL: at.room(0.34, 0.5, 0.12), gripL: 0.3 };
const nearRight: Pose = { handR: at.room(0.26, 0.5, 0.12), gripR: 0.3 };

// Stepping on a box with the left foot; the right one follows.
const onTop: Pose = { footL: [0.1, 0.26, 4, 0.36, 0] };
const onFloor: Pose = {
  hip: [0.028, 0.9, -0.14],
  pelvis: [12, 0, 0],
  ...onTop,
  footR: [-0.1, -0.16, -4, 0, 0],
};
const stepping: Pose = {
  hip: [0.03, 1.05, 0.06],
  pelvis: [16, 0, 0],
  ...onTop,
  footR: [-0.1, -0.13, -4, 0.2, 30],
};
const overEdge: Pose = {
  hip: [0.03, 1.22, 0.19],
  pelvis: [6, 0, 0],
  ...onTop,
  footR: [-0.1, 0.08, -4, 0.46, 12],
};
const onBox: Pose = {
  hip: [0.028, 1.31, 0.24],
  pelvis: [0, 0, 0],
  ...onTop,
  footR: [-0.1, 0.26, -4, 0.36, 0],
};

const lunges: readonly Exercise[] = [
  {
    ...base,
    id: 'kb-lunge-reverse',
    name: 'Goblet reverse lunge',
    level: 1,
    perSide: true,
    ...lungeMain,
    steps: [
      'Hold the bell at your chest.',
      'Step back and lower the knee until it almost touches the floor.',
      'Push through the front heel to stand up.',
    ],
    move: reverseLunge(goblet, { hold: 'horns' }),
  },
  {
    ...base,
    id: 'kb-lunge-rack',
    name: 'Rack reverse lunge',
    level: 2,
    perSide: true,
    ...lungeMain,
    helping: ['obliques', 'hamstrings', 'adductors', 'abs'],
    steps: [
      'Hold one bell in the rack on the side of the leg that steps back.',
      'Lunge back without leaning toward the weight.',
      'Do all reps, then change sides.',
    ],
    move: reverseLunge({ ...rackR, ...freeLeft }),
  },
  {
    ...base,
    id: 'kb-lunge-suitcase',
    name: 'Suitcase lunge',
    level: 1,
    weights: 2,
    perSide: true,
    ...lungeMain,
    helping: ['hamstrings', 'forearms', 'traps', 'calves'],
    steps: [
      'Let a bell hang in each hand.',
      'Step back into a lunge with a tall chest.',
      'Come back up and repeat with the same leg.',
    ],
    move: reverseLunge(sides, { hands: 'LR', hangs: true }),
  },
  {
    ...base,
    id: 'kb-lunge-overhead',
    name: 'Overhead lunge',
    level: 3,
    perSide: true,
    ...lungeMain,
    helping: ['side_delts', 'traps', 'obliques', 'hamstrings', 'abs'],
    steps: [
      'Lock one bell out overhead.',
      'Lunge back slowly while the arm stays by your ear.',
      'Use a light bell until the arm is quiet.',
    ],
    move: reverseLunge({ ...topR, ...freeLeft }),
  },
  {
    ...base,
    id: 'kb-lunge-forward',
    name: 'Goblet forward lunge',
    level: 2,
    perSide: true,
    ...lungeMain,
    steps: [
      'Step forward and land softly on the whole foot.',
      'Lower until both knees are at right angles.',
      'Push the floor away to come back.',
    ],
    move: sequence(
      [
        [0, { ...stand, hip: [0, 0.95, -0.06], ...goblet, ...together }, 0.35],
        [
          0.4,
          { hip: [-0.05, 0.92, 0.02], ...goblet, footL: [0.1, 0.36, 4, 0.1, 0], weightL: 0 },
          0.4,
        ],
        [
          0.4,
          {
            hip: [-0.045, 0.76, 0.2],
            pelvis: [6, 0, 0],
            ...goblet,
            footL: [0.11, 0.66, 4, 0, 0],
            footR: [-0.11, -0.03, -4, 0, 44],
            weightL: 1,
          },
          0.8,
        ],
        [
          0.5,
          {
            hip: [-0.045, 0.54, 0.31],
            pelvis: [8, 0, 0],
            ...goblet,
            footR: [-0.11, -0.05, -2, 0, 62],
          },
          1,
        ],
        [0.15, { hip: [-0.045, 0.54, 0.31], pelvis: [8, 0, 0], ...goblet }, 1],
        [
          0.4,
          {
            hip: [-0.045, 0.78, 0.2],
            pelvis: [4, 0, 0],
            ...goblet,
            footR: [-0.11, -0.03, -4, 0, 40],
            footL: [0.11, 0.66, 4, 0, 0],
          },
          1,
        ],
        [
          0.35,
          { hip: [-0.05, 0.93, 0.02], ...goblet, footL: [0.1, 0.3, 4, 0.09, 0], weightL: 0 },
          0.5,
        ],
        [0.35, { ...stand, hip: [0, 0.95, -0.06], ...goblet, ...together, weightL: 1 }, 0.35],
      ],
      0.35,
      { hold: 'horns', balance: 0 },
    ),
  },
  {
    ...base,
    id: 'kb-split-squat',
    name: 'Split squat',
    level: 1,
    perSide: true,
    ...lungeMain,
    steps: [
      'Take a long step and stay there.',
      'Drop the back knee straight down.',
      'Come up without moving your feet.',
    ],
    move: splitSquat(goblet, { hold: 'horns' }),
  },
  {
    ...base,
    id: 'kb-split-squat-bulgarian',
    name: 'Bulgarian split squat',
    level: 2,
    weights: 2,
    perSide: true,
    ...lungeMain,
    helping: ['hamstrings', 'adductors', 'abductors', 'forearms'],
    steps: [
      'Put the top of the back foot on a bench.',
      'Lower the hips down and a little back.',
      'Push through the front foot; the back leg only balances.',
    ],
    move: reps(
      {
        hip: [0, 0.87, -0.14],
        pelvis: [6, 0, 0],
        ...sides,
        footL: [0.11, 0.1, 6],
        footR: [-0.11, -0.72, 0, 0.3, 100],
        weightR: 0,
      },
      {
        hip: [0, 0.58, -0.27],
        pelvis: [14, 0, 0],
        ...sides,
        head: [-10, 0, 0],
        footR: [-0.11, -0.72, 0, 0.3, 130],
        weightR: 0,
      },
      {},
      {
        hands: 'LR',
        hangs: true,
        balance: 0,
        props: [{ kind: 'bench', at: [0, 0.42, -0.78], size: [0.9, 0.08, 0.3] }],
      },
    ),
  },
  {
    ...base,
    id: 'kb-lunge-lateral',
    name: 'Lateral lunge',
    level: 2,
    perSide: true,
    main: ['quads', 'glutes', 'adductors'],
    helping: ['abductors', 'hamstrings', 'abs'],
    steps: [
      'Hold the bell at your chest and take a long step to the side.',
      'Sit back over that leg, the other one straight.',
      'Push off and return to the middle.',
    ],
    move: sequence(
      [
        [0, { ...stand, ...goblet, foot: [0.1, -0.03, 6] }, 0.35],
        [0.5, { ...sideStep, ...goblet, footL: [0.55, 0, 10, 0.07, 0] }, 0.5],
        [0.3, { ...sideLanding, ...goblet, footL: [0.86, 0, 12, 0, 0] }, 0.7],
        [0.5, { ...sideDown, ...goblet }, 1],
        [0.2, { ...sideDown, ...goblet }, 1],
        [0.45, { ...sideLanding, ...goblet, footL: [0.86, 0, 12, 0, 0] }, 1],
        [0.3, { ...sideStep, ...goblet, footL: [0.55, 0, 10, 0.07, 0] }, 0.6],
        [0.5, { ...stand, ...goblet, footL: [0.1, -0.03, 6, 0, 0] }, 0.35],
      ],
      0.35,
      { hold: 'horns', balance: 0 },
    ),
  },
  {
    ...base,
    id: 'kb-lunge-curtsy',
    name: 'Curtsy lunge',
    level: 2,
    perSide: true,
    main: ['glutes', 'abductors', 'quads'],
    helping: ['adductors', 'hamstrings', 'abs'],
    steps: [
      'Step back and across, behind the standing leg.',
      'Lower with the hips facing forward.',
      'Push through the front heel to return.',
    ],
    move: sequence(
      [
        [0, { ...stand, ...goblet, ...together }, 0.35],
        [
          0.6,
          {
            hip: [0.03, 0.86, -0.12],
            pelvis: [6, 0, 0],
            ...goblet,
            footR: [0.08, -0.36, -14, 0.06, 26],
          },
          0.6,
        ],
        [
          0.7,
          {
            hip: [0.06, 0.6, -0.2],
            pelvis: [14, 0, 0],
            ...goblet,
            footR: [0.3, -0.6, -18, 0, 58],
            weightR: 0.5,
          },
          1,
        ],
        [0.2, { hip: [0.06, 0.6, -0.2], pelvis: [14, 0, 0], ...goblet }, 1],
        [
          0.65,
          {
            hip: [0.03, 0.86, -0.12],
            pelvis: [6, 0, 0],
            ...goblet,
            footR: [0.08, -0.36, -14, 0.06, 26],
          },
          0.8,
        ],
        [0.5, { ...stand, ...goblet, ...together }, 0.35],
      ],
      0.35,
      { hold: 'horns' },
    ),
  },
  {
    ...base,
    id: 'kb-step-up',
    name: 'Step-up',
    level: 1,
    weights: 2,
    perSide: true,
    ...lungeMain,
    helping: ['hamstrings', 'calves', 'forearms', 'abductors'],
    steps: [
      'Put the whole foot on the box.',
      'Lean a little forward and stand up on that leg.',
      'Lower slowly; do not jump off the back foot.',
    ],
    move: sequence(
      [
        [0, { ...onFloor, ...sides, weightL: 1, weightR: 1 }, 0.4],
        // The foot goes up in front of the box, then over its edge.
        [0.6, { ...stepping, weightR: 0 }, 1],
        [0.45, overEdge, 1],
        [0.35, { ...onBox, weightR: 1 }, 0.7],
        [0.4, onBox, 0.5],
        [0.4, { ...overEdge, weightR: 0 }, 0.7],
        [0.55, stepping, 0.9],
        [0.6, { ...onFloor, weightR: 1 }, 0.5],
      ],
      0.3,
      {
        hands: 'LR',
        hangs: true,
        balance: 0,
        props: [{ kind: 'box', at: [0, 0.36, 0.34], size: [0.6, 0.36, 0.42] }],
      },
    ),
  },
  {
    ...base,
    id: 'kb-lunge-pass-through',
    name: 'Lunge pass-through',
    level: 3,
    main: ['quads', 'glutes'],
    helping: ['obliques', 'forearms', 'adductors', 'abs'],
    steps: [
      'Stay low in a split stance.',
      'Pass the bell under the front thigh from one hand to the other.',
      'Fold at the hips with a flat back; the hips stay at one height.',
    ],
    move: sequence(
      [
        [0, { ...under, ...splitFeet(), ...bellRight, ...nearLeft }, 0.8],
        [0.75, { ...under, ...bellBelow }, 1],
        [0.75, { ...under, ...bellLeft, ...nearRight }, 0.8],
        [0.75, { ...under, ...bellBelow }, 1],
      ],
      0.75,
      { balance: 0 },
    ),
  },
];

const hips: readonly Exercise[] = [
  {
    ...base,
    id: 'kb-glute-bridge',
    name: 'Glute bridge',
    level: 1,
    main: ['glutes'],
    helping: ['hamstrings', 'adductors', 'abs'],
    steps: [
      'Lie on your back with bent knees, the bell on your hips.',
      'Push through the heels and lift the hips until the body is straight.',
      'Squeeze for a second and lower slowly.',
    ],
    move: lifts(
      { ...lie, both: at.chest(0, -0.41, 0.36), swing: 0 },
      { ...bridge, both: at.chest(0, -0.42, 0.34) },
      { hold: 0.7 },
      { hold: 'horns', balance: 0, props: [{ kind: 'mat', at: [0, 0.012, 0] }] },
    ),
  },
  {
    ...base,
    id: 'kb-glute-bridge-single-leg',
    name: 'Single-leg bridge',
    level: 2,
    perSide: true,
    main: ['glutes', 'hamstrings'],
    helping: ['abductors', 'abs', 'lower_back'],
    steps: [
      'Set up as in the glute bridge and lift one foot.',
      'Drive up with the other leg, hips level.',
      'Lower with control.',
    ],
    move: lifts(
      {
        ...lie,
        both: at.chest(0.06, -0.38, 0.39),
        footL: [0.1, 0.44, 4],
        footR: [-0.1, 0.62, 0, 0.42, -30],
        weightR: 0,
      },
      {
        ...bridge,
        both: at.chest(0.05, -0.41, 0.34),
        footL: [0.1, 0.44, 4],
        footR: [-0.1, 0.78, 0, 0.52, -40],
        weightR: 0,
      },
      { hold: 0.6 },
      { hold: 'horns', balance: 0, props: [{ kind: 'mat', at: [0, 0.012, 0] }] },
    ),
  },
  {
    ...base,
    id: 'kb-hip-thrust',
    name: 'Hip thrust',
    level: 1,
    main: ['glutes'],
    helping: ['hamstrings', 'quads', 'abs'],
    steps: [
      'Lean your upper back on a bench, the bell on your hips.',
      'Drive the hips up until the thighs are level.',
      'Keep the chin in and the ribs down.',
    ],
    move: lifts(
      {
        hip: [0, 0.2, 0],
        pelvis: [-50, 0, 0],
        spine: [6, 0, 0],
        head: [16, 0, 0],
        foot: [0.17, 0.42, 8],
        both: at.chest(0, -0.27, 0.43),
      },
      {
        hip: [0, 0.45, 0.02],
        pelvis: [-88, 0, 0],
        spine: [4, 0, 0],
        head: [34, 0, 0],
        both: at.chest(0, -0.42, 0.34),
      },
      { hold: 0.7 },
      {
        hold: 'horns',
        balance: 0,
        props: [{ kind: 'bench', at: [0, 0.38, -0.5], size: [0.9, 0.08, 0.3] }],
      },
    ),
  },
  {
    ...base,
    id: 'kb-calf-raise',
    name: 'Calf raise',
    level: 1,
    weights: 2,
    main: ['calves'],
    helping: ['shins', 'forearms'],
    steps: [
      'Stand tall with the bells at your sides.',
      'Rise as high as you can on the balls of your feet.',
      'Pause, then lower slowly.',
    ],
    move: lifts(
      { ...stand, ...sides, foot: [0.1, -0.03, 6, 0, 0] },
      { hip: [0, 1.05, 0.03], pelvis: [0, 0, 0], ...sides, foot: [0.1, -0.03, 6, 0, 40] },
      { hold: 0.6 },
      { hands: 'LR', hangs: true, balance: 0 },
    ),
  },
  {
    ...base,
    id: 'kb-calf-raise-single-leg',
    name: 'Single-leg calf raise',
    level: 2,
    perSide: true,
    main: ['calves'],
    helping: ['shins', 'abductors', 'forearms'],
    steps: [
      'Hold the bell on the side of the working leg.',
      'Touch a wall with the free hand and rise on one foot.',
      'Lower until you feel a stretch.',
    ],
    move: lifts(
      {
        ...stand,
        ...suitcase,
        handL: at.chest(0.2, -0.08, 0.42),
        gripL: 0,
        footR: [-0.05, -0.03, -4, 0, 0],
        footL: [0.09, -0.2, 4, 0.2, 40],
        weightL: 0,
      },
      {
        hip: [0, 1.05, 0.03],
        ...suitcase,
        handL: at.chest(0.2, -0.08, 0.42),
        gripL: 0,
        footR: [-0.05, -0.03, -4, 0, 40],
      },
      { hold: 0.6 },
      { hangs: true, balance: 0 },
    ),
  },
  {
    ...base,
    id: 'kb-march',
    name: 'Rack march',
    level: 2,
    weights: 2,
    main: ['abs', 'quads'],
    helping: ['glutes', 'abductors', 'obliques', 'calves'],
    steps: [
      'Hold two bells in the rack.',
      'Lift one knee to hip height without leaning back.',
      'Put it down softly and change legs.',
    ],
    move: bothSides(
      { ...stand, ...racks, foot: [0.09, -0.03, 6, 0, 0] },
      {
        ...stand,
        ...racks,
        footL: [0.1, 0.12, 4, 0.42, 10],
        weightL: 0,
        footR: [-0.09, -0.03, -6],
      },
      {
        ...stand,
        ...racks,
        footR: [-0.1, 0.12, -4, 0.42, 10],
        weightR: 0,
        footL: [0.09, -0.03, 6],
      },
      0.8,
      { hands: 'LR' },
    ),
  },
];

export const kettlebellLower: readonly Exercise[] = [
  ...swings,
  ...hinges,
  ...squats,
  ...lunges,
  ...hips,
];
