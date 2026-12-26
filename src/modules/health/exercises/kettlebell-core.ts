// Kettlebell: core, get-ups, carries, snatches and whole-body work.
import {
  bothSides,
  cleanKeys,
  holds,
  legLift,
  lifts,
  reps,
  sequence,
  snatch,
  timed,
} from './build';
import {
  at,
  feet,
  freeLeft,
  halfHinge,
  hinge,
  kneel,
  lie,
  lieStraight,
  pickUp,
  plank,
  plankLow,
  type Pose,
  racks,
  rackR,
  splitDown,
  splitFeet,
  splitUp,
  squat,
  stand,
  topR,
  tops,
} from './poses';
import type { Exercise } from './types';
import type { Side } from '../figure/skeleton';
import type { Point } from '../figure/types';

const base = { equipment: 'kettlebell', weights: 1 } as const;
const two = { hands: 'LR' } as const;
const mat = { balance: 0, props: [{ kind: 'mat', at: [0, 0.012, 0] }] } as const;

const snatches: readonly Exercise[] = [
  {
    ...base,
    id: 'kb-snatch',
    name: 'One-arm snatch',
    level: 3,
    perSide: true,
    main: ['glutes', 'hamstrings', 'side_delts'],
    helping: ['traps', 'lower_back', 'front_delts', 'forearms', 'abs'],
    steps: [
      'Swing with one hand and pull the bell close as it passes your chest.',
      'Punch the hand up through the handle so the bell does not hit the forearm.',
      'Lock out, then let it fall in front of you into the next swing.',
    ],
    move: snatch(),
  },
  {
    ...base,
    id: 'kb-snatch-double',
    name: 'Double snatch',
    level: 3,
    weights: 2,
    main: ['glutes', 'hamstrings', 'side_delts'],
    helping: ['traps', 'lower_back', 'front_delts', 'abs', 'forearms'],
    steps: [
      'Hike two light bells.',
      'Drive the hips and punch both hands up at the same time.',
      'Lower to the rack first if the drop feels hard.',
    ],
    move: snatch({ double: true }),
  },
  {
    ...base,
    id: 'kb-snatch-half',
    name: 'Half snatch',
    level: 2,
    perSide: true,
    main: ['glutes', 'hamstrings', 'side_delts'],
    helping: ['traps', 'triceps', 'lower_back', 'abs'],
    steps: [
      'Snatch the bell overhead.',
      'Lower it to the rack instead of dropping it from the top.',
      'From the rack, hike it into the next rep.',
    ],
    move: timed(
      [
        ...snatch().keys.slice(0, 6),
        { t: 2.1, ...stand, handR: at.chest(0.21, 0.25, 0.13), palmR: 0, swingR: 150, effort: 0.6 },
        { t: 2.6, ...stand, ...rackR, effort: 0.5 },
        { t: 2.9, ...stand, ...rackR, effort: 0.4 },
        {
          t: 3.35,
          hip: [0, 0.915, -0.07],
          pelvis: [10, 0, 0],
          handR: at.chest(0.12, -0.4, 0.18),
          palmR: -40,
          swingR: 10,
          effort: 0.4,
        },
        { t: 3.65, ...halfHinge, handR: at.reach(6, -40, 1), palmR: -65, swingR: 0, effort: 0.4 },
      ],
      4.05,
      { balance: 0.7 },
    ),
  },
  {
    ...base,
    id: 'kb-snatch-dead',
    name: 'Dead snatch',
    level: 3,
    perSide: true,
    main: ['glutes', 'quads', 'side_delts'],
    helping: ['hamstrings', 'traps', 'lower_back', 'front_delts'],
    steps: [
      'The bell stands on the floor between your feet.',
      'Jump it up along the body in one pull.',
      'Lock out, then bring it down to the floor.',
    ],
    move: sequence(
      [
        [
          0,
          {
            ...pickUp,
            spine: [4, 0, -6],
            ...feet(0.25, 18),
            handR: at.reach(22, -52, 0.95),
            palmR: -70,
            swingR: 0,
            handL: at.reach(36, 75, 0.97),
            palmL: 0,
            gripL: 0.25,
          },
          0.6,
        ],
        [0.45, { hip: [0, 0.86, -0.14], pelvis: [22, 0, 0], handR: at.reach(16, -55, 0.97) }, 1],
        [0.22, { ...stand, ...freeLeft, handR: at.chest(0.18, -0.2, 0.22), palmR: -55 }, 1],
        [0.22, { ...stand, handR: at.chest(0.2, 0.26, 0.2), palmR: -35, swingR: 45 }, 0.9],
        [0.28, { ...stand, ...topR }, 0.8],
        [0.6, { ...stand, ...topR }, 0.5],
        [0.5, { ...stand, handR: at.chest(0.2, 0.2, 0.22), palmR: -30, swingR: 70 }, 0.4],
        [
          0.4,
          {
            ...stand,
            hip: [0, 0.9, -0.08],
            handR: at.chest(0.17, -0.36, 0.2),
            palmR: -60,
            swingR: 0,
          },
          0.4,
        ],
      ],
      0.75,
      { balance: 0.8 },
    ),
  },
];

/**
 * The arm with the bell stays straight up from the shoulder while the body moves under it. Points in
 * the room would bend it on the way, and a bent elbow under a bell overhead is how people get hurt.
 */
const upright: Pose = { handR: at.reach(179, 4, 1.3), palmR: -35, swingR: 150 };
const getUpSteps = [
  [
    0,
    {
      ...lie,
      footL: [0.34, 0.8, 18, 0, -60],
      footR: [-0.2, 0.42, -8],
      ...upright,
      handL: at.room(0.62, 0.055, -0.28),
      wristL: 0,
      palmL: -80,
      gripL: 0,
    },
    0.5,
  ],
  // Up to the elbow, then to the hand.
  [
    1.2,
    {
      hip: [0.02, 0.13, 0],
      pelvis: [-52, -8, -20],
      spine: [16, -4, -14],
      head: [6, 0, 16],
      ...upright,
      handL: at.room(0.56, 0.065, -0.12),
      wristL: -10,
    },
    0.9,
  ],
  [
    1.0,
    {
      hip: [0.02, 0.14, 0],
      pelvis: [-30, -8, -20],
      spine: [6, -6, -12],
      head: [0, 0, 20],
      ...upright,
      handL: at.room(0.42, 0.08, -0.34),
      wristL: -75,
    },
    0.8,
  ],
  // Hips high, leg sweeps back to the knee.
  [
    1.0,
    {
      hip: [0.06, 0.4, -0.06],
      pelvis: [-30, -14, -20],
      spine: [2, -14, -8],
      footL: [0.36, 0.72, 18, 0, -50],
      ...upright,
      handL: at.room(0.42, 0.08, -0.36),
      wristL: -75,
    },
    1,
  ],
  [
    1.1,
    {
      hip: [0.06, 0.5, -0.1],
      pelvis: [14, -30, -14],
      spine: [0, -16, -4],
      head: [0, 0, 14],
      footL: [0.16, -0.5, 10, 0, 78],
      footR: [-0.2, 0.3, -10],
      weightL: 0.6,
      ...upright,
      handL: at.room(0.42, 0.08, -0.26),
      wristL: -75,
    },
    1,
  ],
  // Tall in the half-kneel, then stand.
  [
    1.0,
    {
      hip: [0.0, 0.53, -0.2],
      pelvis: [4, 0, 0],
      spine: [0, 0, 0],
      head: [0, 0, 0],
      footL: [0.11, -0.66, 0, 0, 62],
      footR: [-0.11, 0.08, -6],
      ...topR,
      handR: at.reach(178, 4, 1.3),
      handL: at.relaxed,
      wristL: 0,
      palmL: 0,
      gripL: 0.25,
    },
    0.8,
  ],
  [1.0, { hip: [0, 0.86, -0.06], pelvis: [6, 0, 0], footL: [0.11, -0.3, 2, 0.06, 26], ...topR }, 1],
  [
    0.7,
    {
      ...stand,
      footL: [0.13, 0.06, 8, 0, 0],
      footR: [-0.13, 0.06, -8],
      hip: [0, 0.95, 0.06],
      ...topR,
    },
    0.6,
  ],
] as const satisfies Parameters<typeof sequence>[0];

const getUps: readonly Exercise[] = [
  {
    ...base,
    id: 'kb-turkish-get-up',
    name: 'Turkish get-up',
    level: 3,
    perSide: true,
    main: ['abs', 'side_delts', 'glutes'],
    helping: ['obliques', 'triceps', 'quads', 'traps', 'serratus'],
    steps: [
      'Lie down with the bell pressed up and that knee bent.',
      'Roll to the elbow, then to the straight hand, eyes on the bell.',
      'Lift the hips, sweep the leg back under you to a half-kneel.',
      'Stand up. Go back down through the same positions.',
    ],
    move: sequence(
      [
        ...getUpSteps,
        [0.6, getUpSteps[7][1], 0.5],
        ...[6, 5, 4, 3, 2, 1].map((i) => [1, getUpSteps[i]?.[1] ?? stand, 0.7] as const),
      ],
      1.2,
      mat,
    ),
  },
  {
    ...base,
    id: 'kb-half-get-up',
    name: 'Half get-up',
    level: 2,
    perSide: true,
    main: ['abs', 'obliques'],
    helping: ['side_delts', 'triceps', 'serratus', 'glutes'],
    steps: [
      'Start lying down with the bell above the shoulder.',
      'Punch it to the ceiling and roll up to the elbow, then to the hand.',
      'Pause with a tall chest and roll back slowly.',
    ],
    move: sequence(
      [
        getUpSteps[0],
        [1.1, getUpSteps[1][1], 1],
        [0.9, getUpSteps[2][1], 0.9],
        [0.4, getUpSteps[2][1], 0.7],
        [0.9, getUpSteps[1][1], 0.8],
      ],
      1.2,
      mat,
    ),
  },
  {
    ...base,
    id: 'kb-windmill',
    name: 'Windmill',
    level: 3,
    perSide: true,
    main: ['obliques', 'side_delts'],
    helping: ['hamstrings', 'glutes', 'abs', 'traps'],
    steps: [
      'Bell locked out overhead, feet turned away from it.',
      'Push the hip out under the bell and slide the free hand down the front leg.',
      'Look at the bell and come up by squeezing the glute.',
    ],
    move: reps(
      {
        ...stand,
        hip: [0, 0.92, -0.03],
        ...topR,
        handL: at.reach(28, 38, 0.98),
        palmL: 0,
        gripL: 0.1,
        footL: [0.26, 0.02, 42],
        footR: [-0.26, -0.03, 24],
      },
      {
        hip: [-0.15, 0.87, -0.14],
        pelvis: [36, -38, 16],
        spine: [6, -28, 24],
        head: [-6, -4, -58],
        handR: at.reach(178, 0, 1.3),
        palmR: 0,
        swingR: 150,
        handL: at.room(0.27, 0.2, 0.16),
        palmL: -20,
      },
      { down: 1.9, up: 1.6 },
      { balance: 0.6 },
    ),
  },
  {
    ...base,
    id: 'kb-windmill-low',
    name: 'Low windmill',
    level: 2,
    perSide: true,
    main: ['obliques', 'hamstrings'],
    helping: ['glutes', 'abs', 'side_delts', 'forearms'],
    steps: [
      'The bell hangs from the lower hand, the other arm points up.',
      'Hinge over the front hip and follow the leg down.',
      'Stand up tall without bending the top arm.',
    ],
    move: reps(
      {
        ...stand,
        hip: [0, 0.92, -0.03],
        handL: at.reach(178, 4, 1.3),
        palmL: 0,
        gripL: 0.1,
        handR: at.reach(24, 34, 1),
        palmR: 0,
        footR: [-0.26, 0.02, -42],
        footL: [0.26, -0.03, -24],
      },
      {
        hip: [0.15, 0.87, -0.14],
        pelvis: [36, 38, -16],
        spine: [6, 28, -24],
        head: [-6, 4, 58],
        handL: at.reach(178, 0, 1.3),
        handR: at.room(0.24, 0.42, 0.2),
        palmR: -20,
      },
      { down: 1.9, up: 1.6 },
      { hangs: true, balance: 0.6 },
    ),
  },
  {
    ...base,
    id: 'kb-bent-press',
    name: 'Bent press',
    level: 3,
    perSide: true,
    main: ['obliques', 'side_delts', 'triceps'],
    helping: ['lats', 'glutes', 'hamstrings', 'abs'],
    steps: [
      'Rack the bell and turn the feet away from it.',
      'Lean and fold under the bell while the forearm stays upright.',
      'When the arm is straight, stand up with it.',
    ],
    move: sequence(
      [
        [
          0,
          {
            ...stand,
            hip: [0, 0.92, -0.03],
            ...rackR,
            ...freeLeft,
            footL: [0.24, 0.02, 40],
            footR: [-0.24, -0.03, 20],
          },
          0.6,
        ],
        [
          1.5,
          {
            hip: [-0.14, 0.84, -0.15],
            pelvis: [34, -34, 14],
            spine: [6, -28, 22],
            head: [-6, -4, -54],
            handR: at.reach(170, 14, 1.2),
            palmR: 0,
            swingR: 150,
            handL: at.room(0.21, 0.4, 0.24),
            palmL: -20,
          },
          1,
        ],
        [
          0.4,
          {
            hip: [-0.14, 0.84, -0.15],
            pelvis: [34, -34, 14],
            spine: [6, -28, 22],
            head: [-6, -4, -54],
            handR: at.reach(176, 4, 1.3),
          },
          0.9,
        ],
        [1.4, { ...stand, hip: [0, 0.92, -0.03], ...topR, ...freeLeft }, 0.8],
        [0.4, { ...stand, hip: [0, 0.92, -0.03], ...topR }, 0.5],
      ],
      1.2,
      { balance: 0.6 },
    ),
  },
];

const boat: Pose = {
  hip: [0, 0.12, -0.1],
  pelvis: [-30, 0, 0],
  spine: [16, 0, 0],
  head: [8, 0, 0],
  foot: [0.1, 0.6, 4, 0.1, 0],
};

// ---- a bell that goes from hand to hand

const onBell = (side: Side, [x, y, z]: Point): Pose =>
  side === 'L'
    ? { handL: at.room(x, y, z), palmL: -70, gripL: 1, wristL: 0 }
    : { handR: at.room(-x, y, z), palmR: -70, gripR: 1, wristR: 0 };
const free = (side: Side, x: number, y: number, z: number): Pose =>
  side === 'L'
    ? { handL: at.room(x, y, z), palmL: -40, gripL: 0.3 }
    : { handR: at.room(x, y, z), palmR: -40, gripR: 0.3 };

/** Around one leg, in between, around the other. The left hand has the left half, and so on. */
function figureEight() {
  const body: Pose = {
    hip: [0, 0.62, -0.34],
    pelvis: [57, 0, 0],
    head: [-14, 0, 0],
    ...feet(0.29, 22),
  };
  const half = (side: Side) => {
    const other: Side = side === 'L' ? 'R' : 'L';
    const out = side === 'L' ? 1 : -1;
    const bell = (x: number, y: number, z: number): Point => [x * out, y, z];
    // The bell goes back between the legs, and the other shoulder follows it down.
    const behind = bell(0.27, 0.38, -0.15);
    const beside = bell(0.48, 0.42, -0.1);
    const ahead = bell(0.42, 0.4, 0.24);
    const between = bell(0.02, 0.38, 0.2);
    const step = (point: Point, twist: number, away: Pose) =>
      [
        0.36,
        { ...body, spine: [14, 0, twist * out], passed: point, ...onBell(side, point), ...away },
        0.8,
      ] as const;
    return [
      step(behind, 24, onBell(other, behind)),
      step(beside, -8, free(other, 0.0, 0.5, 0.18)),
      step(ahead, -4, free(other, 0.38, 0.52, 0.26)),
      step(between, 0, free(other, 0.5, 0.46, -0.04)),
    ];
  };
  const [first, ...others] = [...half('L'), ...half('R')];
  return sequence([[0, first?.[1] ?? body, 0.8], ...others], 0.36);
}

const HIPS_HIGH = 0.9;
const front: Point = [0, HIPS_HIGH, 0.3];
const behind: Point = [0, HIPS_HIGH, -0.24];
const ringFront: Pose = { passed: front, ...onBell('L', front), ...onBell('R', front) };
const ringBack: Pose = { passed: behind, ...onBell('L', behind), ...onBell('R', behind) };
const ringRight: Pose = {
  passed: [-0.43, HIPS_HIGH, 0.02],
  ...onBell('R', [-0.43, HIPS_HIGH, 0.02]),
  ...free('L', 0.36, HIPS_HIGH, 0.02),
};
const ringLeft: Pose = {
  passed: [0.43, HIPS_HIGH, 0.02],
  ...onBell('L', [0.43, HIPS_HIGH, 0.02]),
  ...free('R', 0.36, HIPS_HIGH, 0.02),
};

const widePlank: Pose = { ...plank, foot: [0.24, -1, 0, 0, 62] };
const bellLeft: Point = [0.17, 0.235, 0.2];
const bellRight: Point = [-0.17, 0.235, 0.2];
const onFloor = (side: Side): Pose =>
  side === 'L'
    ? { handL: at.room(0.22, 0.03, 0.46), palmL: -80, gripL: 0, wristL: -70 }
    : { handR: at.room(0.22, 0.03, 0.46), palmR: -80, gripR: 0, wristR: -70 };

const cores: readonly Exercise[] = [
  {
    ...base,
    id: 'kb-russian-twist',
    name: 'Russian twist',
    level: 2,
    main: ['obliques', 'abs'],
    helping: ['quads', 'front_delts'],
    steps: [
      'Sit back with bent knees until the stomach works.',
      'Turn the chest and carry the bell to one hip, then the other.',
      'Move the ribs, not only the arms.',
    ],
    move: sequence(
      [
        [0, { ...boat, both: at.chest(0, 0.0, 0.33) }, 0.7],
        // Over the thigh, then down beside the hip.
        [0.3, { ...boat, spine: [16, 0, 20], both: at.chest(0.16, -0.02, 0.34) }, 0.85],
        [0.3, { ...boat, spine: [16, 0, 36], both: at.chest(0.26, -0.29, 0.3) }, 1],
        [0.3, { ...boat, spine: [16, 0, 20], both: at.chest(0.16, -0.02, 0.34) }, 0.85],
        [0.3, { ...boat, spine: [16, 0, 0], both: at.chest(0, 0.0, 0.33) }, 0.7],
        [0.3, { ...boat, spine: [16, 0, -20], both: at.chest(-0.16, -0.02, 0.34) }, 0.85],
        [0.3, { ...boat, spine: [16, 0, -36], both: at.chest(-0.26, -0.29, 0.3) }, 1],
        [0.3, { ...boat, spine: [16, 0, -20], both: at.chest(-0.16, -0.02, 0.34) }, 0.85],
      ],
      0.3,
      { hold: 'horns', ...mat },
    ),
  },
  {
    ...base,
    id: 'kb-sit-up',
    name: 'Weighted sit-up',
    level: 2,
    main: ['abs'],
    helping: ['obliques', 'quads'],
    steps: [
      'Lie down with the bell at your chest.',
      'Curl up one vertebra at a time.',
      'Lower just as slowly.',
    ],
    move: lifts(
      { ...lie, foot: [0.19, 0.58, 8], both: at.chest(0, 0.04, 0.31) },
      {
        hip: [0, 0.12, 0],
        pelvis: [-33, 0, 0],
        spine: [28, 0, 0],
        head: [6, 0, 0],
        both: at.chest(0, 0.04, 0.31),
      },
      { down: 1.3, up: 1.6 },
      { hold: 'horns', ...mat },
    ),
  },
  {
    ...base,
    id: 'kb-sit-up-press',
    name: 'Sit-up and press',
    level: 3,
    main: ['abs', 'front_delts'],
    helping: ['triceps', 'obliques', 'chest'],
    steps: [
      'Sit up with the bell at your chest.',
      'Press it overhead at the top.',
      'Bring it back to the chest and roll down.',
    ],
    move: sequence(
      [
        [0, { ...lie, foot: [0.19, 0.58, 8], both: at.chest(0, 0.04, 0.31) }, 0.5],
        [
          1.2,
          {
            hip: [0, 0.12, 0],
            pelvis: [-36, 0, 0],
            spine: [28, 0, 0],
            head: [0, 0, 0],
            both: at.chest(0, 0.04, 0.31),
          },
          1,
        ],
        [
          0.7,
          {
            hip: [0, 0.12, 0],
            pelvis: [-22, 0, 0],
            spine: [14, 0, 0],
            both: at.reach(176, 0, 1.02),
          },
          1,
        ],
        [
          0.3,
          {
            hip: [0, 0.12, 0],
            pelvis: [-22, 0, 0],
            spine: [14, 0, 0],
            both: at.reach(176, 0, 1.02),
          },
          0.7,
        ],
        [
          0.6,
          {
            hip: [0, 0.12, 0],
            pelvis: [-36, 0, 0],
            spine: [28, 0, 0],
            both: at.chest(0, 0.04, 0.31),
          },
          0.8,
        ],
      ],
      1.4,
      { hold: 'horns', ...mat },
    ),
  },
  {
    ...base,
    id: 'kb-dead-bug',
    name: 'Dead bug with bell',
    level: 1,
    perSide: true,
    main: ['abs'],
    helping: ['serratus', 'obliques', 'quads'],
    steps: [
      'Hold the bell straight above your chest, legs in the air.',
      'Stretch one leg out close to the floor.',
      'The lower back stays on the floor the whole time.',
    ],
    move: bothSides(
      {
        ...lie,
        both: at.chest(0, 0, 0.58),
        footL: [0.1, 0.4, 2, 0.5, 0],
        footR: [-0.1, 0.4, -2, 0.5, 0],
        weight: 0,
      },
      {
        ...lie,
        both: at.chest(0, 0, 0.58),
        footL: [0.1, 0.84, 2, 0.1, -40],
        footR: [-0.1, 0.4, -2, 0.5, 0],
      },
      {
        ...lie,
        both: at.chest(0, 0, 0.58),
        footR: [-0.1, 0.84, -2, 0.1, -40],
        footL: [0.1, 0.4, 2, 0.5, 0],
      },
      1.3,
      { hold: 'horns', ...mat },
    ),
  },
  {
    ...base,
    id: 'kb-plank-pull-through',
    name: 'Plank pull-through',
    level: 2,
    main: ['abs', 'obliques'],
    helping: ['front_delts', 'lats', 'serratus', 'quads'],
    steps: [
      'High plank with the bell beside one hand.',
      'Reach under your chest and drag it to the other side.',
      'Hips stay still. Change hands.',
    ],
    move: sequence(
      [
        // The right hand reaches under and drags the bell to its side, then the left hand.
        [0, { ...widePlank, passed: bellLeft, ...onFloor('L'), ...onFloor('R') }, 0.7],
        [0.6, { ...widePlank, passed: bellLeft, ...onBell('R', bellLeft) }, 1],
        [0.75, { ...widePlank, passed: bellRight, ...onBell('R', bellRight) }, 1],
        [0.45, { ...widePlank, passed: bellRight, ...onFloor('R') }, 0.7],
        [0.6, { ...widePlank, passed: bellRight, ...onBell('L', bellRight) }, 1],
        [0.75, { ...widePlank, passed: bellLeft, ...onBell('L', bellLeft) }, 1],
      ],
      0.45,
      { straightLegs: true, balance: 0 },
    ),
  },
  {
    ...base,
    id: 'kb-side-bend',
    name: 'Side bend',
    level: 1,
    perSide: true,
    main: ['obliques'],
    helping: ['lower_back', 'forearms', 'abductors'],
    steps: [
      'Hold one bell at your side.',
      'Bend sideways toward it without turning.',
      'Pull yourself up with the other side of the waist.',
    ],
    move: reps(
      {
        ...stand,
        handR: at.side,
        palmR: 0,
        handL: at.chest(0.24, -0.54, -0.02),
        palmL: 0,
        gripL: 0.2,
        ...feet(0.15),
      },
      { ...stand, spine: [0, 28, 0], handR: at.reach(18, 85, 1) },
      {},
      { hangs: true },
    ),
  },
  {
    ...base,
    id: 'kb-woodchop',
    name: 'Woodchop',
    level: 2,
    perSide: true,
    main: ['obliques', 'abs'],
    helping: ['glutes', 'side_delts', 'quads'],
    steps: [
      'Start with the bell outside one knee.',
      'Bring it across the body to above the other shoulder.',
      'Turn on the back foot and keep the arms long.',
    ],
    move: lifts(
      {
        hip: [-0.06, 0.66, -0.18],
        pelvis: [32, 0, -16],
        spine: [8, 0, -26],
        head: [-7, 0, 0],
        both: at.room(-0.4, 0.66, 0.24),
        footL: [0.22, -0.03, 12, 0, 14],
        footR: [-0.22, -0.03, -18],
      },
      {
        hip: [0.06, 0.93, -0.03],
        pelvis: [0, 0, 16],
        spine: [-2, 0, 26],
        head: [0, 0, 0],
        both: at.chest(0.2, 0.2, 0.4),
        footL: [0.22, -0.03, 18, 0, 0],
        footR: [-0.22, -0.03, 6, 0, 26],
      },
      {},
      { hold: 'horns' },
    ),
  },
  {
    ...base,
    id: 'kb-figure-eight',
    name: 'Figure eight',
    level: 2,
    main: ['abs', 'obliques'],
    helping: ['hamstrings', 'glutes', 'forearms', 'lower_back'],
    steps: [
      'Stay in a half squat with a flat back.',
      'Pass the bell between and around the legs from hand to hand.',
      'Draw an eight, then change direction.',
    ],
    move: { ...figureEight(), balance: 0 },
  },
  {
    ...base,
    id: 'kb-around-the-world',
    name: 'Around the world',
    level: 1,
    main: ['abs', 'obliques'],
    helping: ['forearms', 'side_delts', 'glutes'],
    steps: [
      'Stand tall and pass the bell around your waist.',
      'Change hands in front and behind the back.',
      'Hips and ribs do not move.',
    ],
    move: sequence(
      [
        [0, { ...stand, ...feet(0.14), ...ringFront }, 0.7],
        [0.5, { ...stand, ...ringRight }, 1],
        [0.5, { ...stand, ...ringBack }, 0.8],
        [0.5, { ...stand, ...ringLeft }, 1],
      ],
      0.5,
    ),
  },
  {
    ...base,
    id: 'kb-sit-up-overhead',
    name: 'Overhead sit-up',
    level: 3,
    perSide: true,
    main: ['abs', 'obliques'],
    helping: ['side_delts', 'triceps', 'serratus'],
    steps: [
      'Lie down with one bell pressed up.',
      'Sit up while the arm stays straight above the shoulder.',
      'Lower slowly and keep looking forward.',
    ],
    move: lifts(
      {
        ...lieStraight,
        foot: [0.2, 0.86, 10, 0, -70],
        ...upright,
        handL: at.room(0.5, 0.06, -0.1),
        wristL: 0,
        palmL: -80,
        gripL: 0,
      },
      {
        hip: [0, 0.12, 0],
        pelvis: [-14, 0, 0],
        spine: [14, 0, 0],
        ...upright,
        handL: at.room(0.42, 0.07, -0.08),
        wristL: -75,
      },
      { down: 1.5, up: 1.7 },
      mat,
    ),
  },
  {
    ...base,
    id: 'kb-leg-raise',
    name: 'Leg raise under the bell',
    level: 2,
    main: ['abs'],
    helping: ['quads', 'serratus', 'obliques'],
    steps: [
      'Hold the bell still above your chest.',
      'Raise straight legs until they are upright.',
      'Lower them only as far as the back stays down.',
    ],
    move: legLift({ ...lieStraight, both: at.chest(0, 0, 0.58) }, { hold: 'horns', ...mat }),
  },
  {
    ...base,
    id: 'kb-hollow-hold',
    name: 'Hollow hold with bell',
    level: 2,
    timed: true,
    main: ['abs'],
    helping: ['quads', 'serratus', 'obliques'],
    steps: [
      'Press the lower back into the floor.',
      'Lift shoulders and legs, bell above the chest.',
      'Breathe with small breaths.',
    ],
    move: holds(
      {
        hip: [0, 0.115, 0],
        pelvis: [-90, 0, 0],
        spine: [26, 0, 0],
        head: [16, 0, 0],
        both: at.chest(0, -0.08, 0.5),
        foot: [0.07, 0.82, 4, 0.22, -50],
        weight: 0,
      },
      { hold: 'horns', ...mat },
    ),
  },
];

/** Walking on the spot: enough to show what the trunk and arms do. */
const walk = (hold: Pose, rest: Parameters<typeof sequence>[2] = {}, bodyUp: Pose = stand) =>
  bothSides(
    { ...bodyUp, ...hold, foot: [0.1, -0.03, 5, 0, 0] },
    {
      ...bodyUp,
      ...hold,
      footL: [0.1, 0.05, 4, 0.13, 22],
      weightL: 0.05,
      footR: [-0.1, -0.03, -5, 0, 0],
      weightR: 1,
    },
    {
      ...bodyUp,
      ...hold,
      footR: [-0.1, 0.05, -4, 0.13, 22],
      weightR: 0.05,
      footL: [0.1, -0.03, 5, 0, 0],
      weightL: 1,
    },
    0.5,
    // A walker leans only a little toward the standing leg; more would waddle.
    { balance: 0.07, ...rest },
  );
const carryBase = { ...base, timed: true, level: 1 } as const;

const carries: readonly Exercise[] = [
  {
    ...carryBase,
    id: 'kb-carry-farmer',
    name: 'Farmer’s carry',
    weights: 2,
    main: ['forearms', 'traps'],
    helping: ['abs', 'obliques', 'glutes', 'calves'],
    steps: [
      'Pick up two heavy bells with a flat back.',
      'Walk tall with short, quiet steps.',
      'Shoulders down, ribs over the hips.',
    ],
    move: walk({ hand: at.side, palm: 0 }, { ...two, hangs: true }),
  },
  {
    ...carryBase,
    id: 'kb-carry-suitcase',
    name: 'Suitcase carry',
    perSide: true,
    main: ['obliques', 'forearms'],
    helping: ['abs', 'traps', 'abductors', 'glutes'],
    steps: [
      'Carry one bell at your side.',
      'Walk as if both hands were empty: no leaning.',
      'Change sides after the same distance.',
    ],
    move: walk({ handR: at.side, palmR: 0, ...freeLeft }, { hangs: true }),
  },
  {
    ...carryBase,
    id: 'kb-carry-rack',
    name: 'Rack carry',
    perSide: true,
    main: ['abs', 'obliques'],
    helping: ['front_delts', 'biceps', 'traps', 'glutes'],
    steps: [
      'Hold one bell in the rack, wrist straight.',
      'Walk with level hips.',
      'Breathe behind the brace.',
    ],
    move: walk({ ...rackR, ...freeLeft }),
  },
  {
    ...carryBase,
    id: 'kb-carry-rack-double',
    name: 'Double rack carry',
    level: 2,
    weights: 2,
    main: ['abs'],
    helping: ['front_delts', 'biceps', 'mid_back', 'glutes', 'obliques'],
    steps: [
      'Two bells in the rack, elbows down.',
      'Walk without letting them push you back.',
      'Put them down before the back rounds.',
    ],
    move: walk(racks, two),
  },
  {
    ...carryBase,
    id: 'kb-carry-overhead',
    name: 'Overhead carry',
    level: 2,
    perSide: true,
    main: ['side_delts', 'traps'],
    helping: ['serratus', 'triceps', 'obliques', 'abs'],
    steps: [
      'Lock one bell out, biceps by the ear.',
      'Walk slowly and keep the ribs down.',
      'Lower it when the elbow starts to bend.',
    ],
    move: walk({ ...topR, ...freeLeft }),
  },
  {
    ...carryBase,
    id: 'kb-carry-bottoms-up',
    name: 'Bottoms-up carry',
    level: 3,
    perSide: true,
    main: ['forearms', 'abs'],
    helping: ['front_delts', 'serratus', 'obliques', 'biceps'],
    steps: [
      'Hold a light bell upside down in front of the shoulder.',
      'Forearm upright, handle crushed.',
      'Walk slowly; the bell tells you when you lose tension.',
    ],
    move: walk({ handR: at.chest(0.18, -0.04, 0.24), palmR: 0, swingR: 0, ...freeLeft }),
  },
  {
    ...carryBase,
    id: 'kb-carry-goblet',
    name: 'Goblet carry',
    main: ['abs', 'biceps'],
    helping: ['mid_back', 'forearms', 'front_delts', 'glutes'],
    steps: [
      'Hug the bell to your chest by the horns.',
      'Walk with a tall chest.',
      'Do not rest it on the stomach.',
    ],
    move: walk({ both: at.goblet }, { hold: 'horns' }),
  },
  {
    ...carryBase,
    id: 'kb-carry-cross',
    name: 'Cross carry',
    level: 3,
    weights: 2,
    perSide: true,
    main: ['obliques', 'side_delts'],
    helping: ['forearms', 'traps', 'abs', 'serratus', 'glutes'],
    steps: [
      'One bell overhead, the other at your side.',
      'Walk tall between two very different weights.',
      'Change arms halfway.',
    ],
    move: walk({ ...topR, handL: at.side, palmL: 0, swingL: 0 }, two),
  },
];

/** On one knee, the other foot on its way. */
const steppingUp: Pose = {
  hip: [0, 0.55, -0.07],
  pelvis: [2, 0, 0],
  both: at.goblet,
  footR: [-0.12, -0.52, 0, 0, 62],
};

/** Hands on two bells, the feet jump back into a plank or in again. */
const feetFly: Pose = {
  hip: [0, 0.7, -0.44],
  pelvis: [66, 0, 0],
  spine: [22, 0, 0],
  head: [-12, 0, 0],
  foot: [0.15, -0.72, 4, 0.1, 40],
  weight: 0,
};

const complexes: readonly Exercise[] = [
  {
    ...base,
    id: 'kb-burpee',
    name: 'Bell burpee',
    level: 3,
    weights: 2,
    main: ['quads', 'chest'],
    helping: ['front_delts', 'triceps', 'abs', 'glutes', 'hamstrings'],
    steps: [
      'Hands on two bells, jump the feet back to a plank.',
      'Do one push-up, then jump the feet forward.',
      'Deadlift the bells to standing.',
    ],
    move: sequence(
      [
        [0, { ...stand, hand: at.side, palm: 0, foot: [0.14, -0.03, 4, 0, 0], weight: 1 }, 0.4],
        [
          0.8,
          {
            hip: [0, 0.76, -0.42],
            pelvis: [72, 0, 0],
            spine: [34, 0, 0],
            head: [-12, 0, 0],
            hand: at.room(0.3, 0.235, 0.18),
            palm: -10,
          },
          0.7,
        ],
        [0.24, { ...feetFly, hand: at.room(0.3, 0.235, 0.18) }, 0.9],
        [
          0.24,
          {
            hip: [0, 0.54, -0.44],
            pelvis: [66, 0, 0],
            spine: [2, 0, 0],
            head: [-10, 0, 0],
            hand: at.room(0.3, 0.235, 0.18),
            foot: [0.15, -1.4, 0, 0.012, 62],
            weight: 0,
          },
          0.9,
        ],
        [0.6, { hip: [0, 0.372, -0.38], pelvis: [76, 0, 0], hand: at.room(0.3, 0.235, 0.18) }, 1],
        [
          0.6,
          {
            hip: [0, 0.54, -0.44],
            pelvis: [66, 0, 0],
            hand: at.room(0.3, 0.235, 0.18),
            foot: [0.15, -1.4, 0, 0.012, 62],
          },
          1,
        ],
        [0.24, { ...feetFly, hand: at.room(0.3, 0.235, 0.18) }, 0.9],
        [
          0.24,
          {
            hip: [0, 0.76, -0.42],
            pelvis: [72, 0, 0],
            spine: [34, 0, 0],
            head: [-12, 0, 0],
            hand: at.room(0.3, 0.235, 0.18),
            foot: [0.14, -0.03, 4, 0, 0],
            weight: 1,
          },
          0.8,
        ],
        [0.8, { ...stand, hand: at.side }, 1],
      ],
      0.4,
      { ...two, hangs: true, balance: 0 },
    ),
  },
  {
    ...base,
    id: 'kb-swing-squat',
    name: 'Swing to goblet squat',
    level: 3,
    main: ['glutes', 'quads'],
    helping: ['hamstrings', 'abs', 'biceps', 'lower_back'],
    steps: [
      'Swing the bell and catch it by the horns at your chest.',
      'Squat once.',
      'Push it away and fall into the next swing.',
    ],
    move: sequence(
      [
        [0, { ...hinge, both: at.reach(-30, 0, 0.97), swing: 22, ...feet(0.25, 22), knee: 0 }, 0.8],
        [
          0.24,
          {
            hip: [0, 0.845, -0.18],
            pelvis: [42, 0, 0],
            head: [-8, 0, 0],
            both: at.reach(2, 0, 1),
            swing: 0,
          },
          1,
        ],
        [0.26, { ...stand, both: at.reach(50, 0, 0.95), swing: 0 }, 1],
        [0.34, { ...stand, both: at.chest(0, -0.02, 0.25), swing: 0 }, 0.6],
        [1, { ...squat, both: at.chest(0, -0.02, 0.25), knee: 6 }, 1],
        [0.15, { ...squat, both: at.chest(0, -0.02, 0.25) }, 1],
        [0.95, { ...stand, both: at.chest(0, -0.02, 0.25), knee: 0 }, 0.8],
        [0.4, { ...stand, both: at.reach(56, 0, 0.93) }, 0.4],
        [
          0.42,
          { hip: [0, 0.845, -0.2], pelvis: [42, 0, 0], head: [-8, 0, 0], both: at.reach(4, 0, 1) },
          0.4,
        ],
      ],
      0.26,
      { hold: 'handle', balance: 0.6 },
    ),
  },
  {
    ...base,
    id: 'kb-lunge-press',
    name: 'Lunge and press',
    level: 3,
    perSide: true,
    main: ['quads', 'glutes', 'front_delts'],
    helping: ['triceps', 'abs', 'side_delts', 'hamstrings'],
    steps: [
      'Bell in the rack, sink into a split squat.',
      'Stand up and press at the same time.',
      'Lower the bell as you lower the knee.',
    ],
    move: reps(
      {
        ...splitUp,
        hip: [0, 0.87, -0.24],
        pelvis: [2, 0, 0],
        ...topR,
        ...freeLeft,
        ...splitFeet('L', -0.74, 46),
        weightR: 0.7,
      },
      { ...splitDown, ...rackR, ...splitFeet('L', -0.74, 62) },
    ),
  },
  {
    ...base,
    id: 'kb-deadlift-clean-press',
    name: 'Armor building complex',
    level: 3,
    weights: 2,
    main: ['quads', 'front_delts', 'glutes'],
    helping: ['hamstrings', 'triceps', 'traps', 'abs', 'biceps'],
    steps: [
      'Two cleans, one press and three front squats make one round.',
      'The animation shows one of each.',
      'Rest as long as you need, then do the next round.',
    ],
    move: timed(
      [
        ...cleanKeys({ double: true }),
        { t: 1.4, ...stand, ...racks, effort: 0.6 },
        { t: 2, ...stand, hand: at.chest(0.22, 0.25, 0.13), palm: 0, swing: 150, effort: 1 },
        { t: 2.6, ...stand, ...tops, effort: 0.8 },
        { t: 3, ...stand, ...tops, effort: 0.5 },
        { t: 3.7, ...stand, hand: at.chest(0.22, 0.25, 0.13), palm: 0, swing: 150, effort: 0.6 },
        { t: 4.2, ...stand, ...racks, effort: 0.5 },
        { t: 5.2, ...squat, ...racks, effort: 1 },
        { t: 5.35, ...squat, ...racks, effort: 1 },
        { t: 6.3, ...stand, ...racks, effort: 0.6 },
        {
          t: 6.75,
          hip: [0, 0.915, -0.07],
          pelvis: [10, 0, 0],
          hand: at.chest(0.15, -0.4, 0.19),
          palm: -40,
          swing: 10,
          effort: 0.4,
        },
        { t: 7.05, ...halfHinge, hand: at.reach(4, -30, 1), palm: -60, swing: 0, effort: 0.4 },
      ],
      7.45,
      two,
    ),
  },
  {
    ...base,
    id: 'kb-squat-thrust',
    name: 'Push-up to clean',
    level: 3,
    weights: 2,
    main: ['chest', 'glutes'],
    helping: ['triceps', 'quads', 'abs', 'biceps', 'traps'],
    steps: [
      'One push-up on the bells, feet jump forward.',
      'Clean both bells from the floor to the rack.',
      'Put them down softly and jump back.',
    ],
    move: sequence(
      [
        [
          0,
          {
            ...plank,
            hip: [0, 0.54, -0.44],
            pelvis: [66, 0, 0],
            hand: at.room(0.3, 0.235, 0.18),
            palm: -10,
            swing: 0,
            foot: [0.15, -1.4, 0, 0.012, 62],
            weight: 0,
          },
          0.7,
        ],
        [
          0.6,
          {
            ...plankLow,
            hip: [0, 0.372, -0.38],
            pelvis: [76, 0, 0],
            hand: at.room(0.3, 0.235, 0.18),
          },
          1,
        ],
        [
          0.6,
          {
            ...plank,
            hip: [0, 0.54, -0.44],
            pelvis: [66, 0, 0],
            hand: at.room(0.3, 0.235, 0.18),
            foot: [0.15, -1.4, 0, 0.012, 62],
          },
          1,
        ],
        [0.24, { ...feetFly, hand: at.room(0.3, 0.235, 0.18) }, 0.9],
        [
          0.24,
          {
            hip: [0, 0.76, -0.42],
            pelvis: [72, 0, 0],
            spine: [34, 0, 0],
            head: [-12, 0, 0],
            hand: at.room(0.3, 0.235, 0.18),
            foot: [0.14, -0.03, 4, 0, 0],
            weight: 1,
          },
          0.8,
        ],
        [0.5, { ...stand, hand: at.chest(0.32, -0.42, 0.12), palm: -20, swing: 8 }, 1],
        [0.3, { ...stand, ...racks }, 0.7],
        [0.5, { ...stand, ...racks }, 0.4],
        [
          0.9,
          {
            hip: [0, 0.76, -0.42],
            pelvis: [72, 0, 0],
            spine: [34, 0, 0],
            head: [-12, 0, 0],
            hand: at.room(0.3, 0.235, 0.18),
            palm: -10,
            swing: 0,
            foot: [0.14, -0.03, 4, 0, 0],
            weight: 1,
          },
          0.6,
        ],
        [0.3, { ...feetFly, hand: at.room(0.3, 0.235, 0.18) }, 0.9],
      ],
      0.3,
      { ...two, balance: 0 },
    ),
  },
  {
    ...base,
    id: 'kb-kneeling-to-stand',
    name: 'Kneel to stand',
    level: 2,
    perSide: true,
    main: ['quads', 'glutes'],
    helping: ['abs', 'adductors', 'biceps', 'calves'],
    steps: [
      'Kneel with the bell at your chest.',
      'Put one foot forward and stand up without your hands.',
      'Go down again with the same leg.',
    ],
    move: sequence(
      [
        [
          0,
          {
            ...kneel,
            both: at.goblet,
            footL: [0.12, -0.5, 0, 0, 62],
            footR: [-0.12, -0.5, 0, 0, 62],
            weight: 1,
          },
          0.5,
        ],
        [0.4, { ...steppingUp, footL: [0.12, -0.12, 4, 0.12, 20] }, 0.7],
        [
          0.4,
          {
            ...splitDown,
            hip: [0, 0.54, -0.1],
            pelvis: [6, 0, 0],
            both: at.goblet,
            footL: [0.12, 0.2, 6, 0, 0],
            footR: [-0.12, -0.54, 0, 0, 62],
          },
          0.8,
        ],
        [
          0.8,
          {
            hip: [0, 0.86, 0.06],
            pelvis: [6, 0, 0],
            both: at.goblet,
            footL: [0.12, 0.2, 6, 0, 0],
            footR: [-0.12, -0.2, -4, 0.05, 30],
          },
          1,
        ],
        [
          0.5,
          { ...stand, hip: [0, 0.95, 0.2], both: at.goblet, footR: [-0.12, 0.2, -6, 0, 0] },
          0.6,
        ],
        [
          0.3,
          { ...stand, hip: [0, 0.95, 0.2], both: at.goblet, footR: [-0.12, 0.2, -6, 0, 0] },
          0.4,
        ],
        [
          0.6,
          {
            hip: [0, 0.86, 0.06],
            pelvis: [6, 0, 0],
            both: at.goblet,
            footR: [-0.12, -0.2, -4, 0.05, 30],
          },
          0.8,
        ],
        [
          0.8,
          {
            ...splitDown,
            hip: [0, 0.54, -0.1],
            pelvis: [6, 0, 0],
            both: at.goblet,
            footL: [0.12, 0.2, 6, 0, 0],
            footR: [-0.12, -0.54, 0, 0, 62],
          },
          0.9,
        ],
        [0.45, { ...steppingUp, footL: [0.12, -0.12, 4, 0.12, 20] }, 0.7],
      ],
      0.45,
      { hold: 'horns', balance: 0 },
    ),
  },
  {
    ...base,
    id: 'kb-sots-press',
    name: 'Squat-hold press',
    level: 3,
    perSide: true,
    main: ['front_delts', 'quads'],
    helping: ['abs', 'mid_back', 'triceps', 'adductors'],
    steps: [
      'Sit at the bottom of a rack squat.',
      'Press the bell without losing the tall chest.',
      'Lower it and stay down for the next rep.',
    ],
    move: lifts(
      {
        ...squat,
        pelvis: [18, 0, 0],
        ...rackR,
        handL: at.reach(70, 30, 0.9),
        palmL: -20,
        gripL: 0.2,
        ...feet(0.2, 22),
        knee: 7,
      },
      {
        ...squat,
        hip: [0, 0.55, -0.2],
        pelvis: [22, 0, 0],
        ...topR,
        handR: at.reach(172, 10, 1.2),
        wristR: 0,
        handL: at.reach(70, 30, 0.9),
      },
    ),
  },
];

export const kettlebellCore: readonly Exercise[] = [
  ...snatches,
  ...getUps,
  ...cores,
  ...carries,
  ...complexes,
];
