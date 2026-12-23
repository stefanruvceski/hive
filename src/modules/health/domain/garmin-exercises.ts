// Our exercises in Garmin's words: the category its watch shows and, where Garmin has it, the exact
// exercise, which fills its muscle map.
import type { SessionExercise } from './types';
import { inCatalog } from '../exercises/catalog';

/** The first word found decides, so special cases come before general ones. */
const categories: readonly [string, readonly string[]][] = [
  ['WARM_UP', ['mob ', 'stretch', 'opener']],
  ['CARDIO', ['jumping jack']],
  ['TOTAL_BODY', ['burpee', 'squat thrust', 'mountain climber']],
  ['OLYMPIC_LIFT', ['clean', 'snatch', 'jerk']],
  ['HIP_SWING', ['swing']],
  ['LUNGE', ['split squat', 'lunge', 'step up', 'pass through']],
  ['CORE', ['pull through', 'get up', 'windmill', 'twist', 'dead bug', 'side bend', 'halo']],
  ['CORE', ['around the world', 'figure eight', 'figure 8', 'hollow', 'superman', 'bird dog']],
  ['LEG_RAISE', ['leg raise', 'knee raise']],
  ['CALF_RAISE', ['calf']],
  ['CARRY', ['carry', 'farmer', 'march']],
  ['HIP_RAISE', ['hip thrust', 'bridge']],
  ['DEADLIFT', ['deadlift', 'rdl', 'good morning']],
  ['PUSH_UP', ['push up', 'pushup']],
  ['PULL_UP', ['pull up', 'pullup', 'chin up', 'dead hang', 'pulldown']],
  ['TRICEPS_EXTENSION', ['triceps', 'skull', 'dip']],
  ['LATERAL_RAISE', ['lateral raise', 'front raise', 'rear delt', 'bent over raise']],
  ['FLYE', ['fly']],
  ['CURL', ['curl']],
  ['SHRUG', ['shrug']],
  ['SIT_UP', ['sit up', 'situp']],
  ['CRUNCH', ['crunch', 'bicycle']],
  ['PLANK', ['plank']],
  ['CHOP', ['chop']],
  [
    'BENCH_PRESS',
    ['floor press', 'bench press', 'chest press', 'close grip', 'incline', 'squeeze'],
  ],
  ['SQUAT', ['squat', 'thruster', 'wall sit', 'kneel to stand', 'leg press']],
  ['ROW', ['row', 'high pull', 'pullover']],
  ['SHOULDER_PRESS', ['press', 'military']],
];

type Exact = { words: readonly string[]; category: string; name: string; proven: boolean };

/** `proven` names have been accepted by Garmin before; the others are in its published list. */
const exact: readonly Exact[] = [
  { words: ['get up'], category: 'CORE', name: 'TURKISH_GET_UP', proven: false },
  { words: ['windmill'], category: 'CORE', name: 'KETTLEBELL_WINDMILL', proven: false },
  { words: ['russian twist'], category: 'CORE', name: 'RUSSIAN_TWIST', proven: true },
  { words: ['bulgarian'], category: 'LUNGE', name: 'DUMBBELL_BULGARIAN_SPLIT_SQUAT', proven: true },
  { words: ['pistol'], category: 'SQUAT', name: 'PISTOL_SQUAT', proven: true },
  { words: ['goblet squat'], category: 'SQUAT', name: 'GOBLET_SQUAT', proven: true },
  { words: ['sumo squat'], category: 'SQUAT', name: 'SUMO_SQUAT', proven: true },
  { words: ['thruster'], category: 'SQUAT', name: 'THRUSTER', proven: true },
  {
    words: ['front squat', 'rack squat'],
    category: 'SQUAT',
    name: 'DUMBBELL_FRONT_SQUAT',
    proven: true,
  },
  { words: ['step up'], category: 'SQUAT', name: 'DUMBBELL_STEP_UP', proven: true },
  { words: ['lunge'], category: 'LUNGE', name: 'DUMBBELL_LUNGE', proven: true },
  { words: ['swing'], category: 'HIP_SWING', name: 'SINGLE_ARM_KETTLEBELL_SWING', proven: true },
  {
    words: ['single leg calf'],
    category: 'CALF_RAISE',
    name: 'SINGLE_LEG_STANDING_DUMBBELL_CALF_RAISE',
    proven: true,
  },
  { words: ['push up'], category: 'PUSH_UP', name: 'PUSH_UP', proven: true },
  { words: ['chest fly'], category: 'FLYE', name: 'KETTLEBELL_FLYE', proven: false },
  {
    words: ['close grip floor'],
    category: 'BENCH_PRESS',
    name: 'CLOSE_GRIP_BARBELL_BENCH_PRESS',
    proven: true,
  },
  { words: ['floor press'], category: 'BENCH_PRESS', name: 'DUMBBELL_FLOOR_PRESS', proven: true },
  { words: ['renegade'], category: 'ROW', name: 'RENEGADE_ROW', proven: true },
  {
    words: ['one arm row', 'dead stop row'],
    category: 'ROW',
    name: 'ONE_ARM_BENT_OVER_ROW',
    proven: true,
  },
  { words: ['arnold'], category: 'SHOULDER_PRESS', name: 'ARNOLD_PRESS', proven: true },
  {
    words: ['one arm press', 'overhead press', 'shoulder press'],
    category: 'SHOULDER_PRESS',
    name: 'SINGLE_ARM_DUMBBELL_SHOULDER_PRESS',
    proven: true,
  },
  {
    words: ['rear delt', 'bent over raise'],
    category: 'LATERAL_RAISE',
    name: 'BENT_OVER_LATERAL_RAISE',
    proven: true,
  },
  { words: ['front raise'], category: 'LATERAL_RAISE', name: 'FRONT_RAISE', proven: true },
  { words: ['hammer'], category: 'CURL', name: 'DUMBBELL_HAMMER_CURL', proven: true },
  { words: ['curl'], category: 'CURL', name: 'DUMBBELL_BICEPS_CURL', proven: true },
  { words: ['kickback'], category: 'TRICEPS_EXTENSION', name: 'DUMBBELL_KICKBACK', proven: true },
  {
    words: ['triceps extension', 'overhead triceps'],
    category: 'TRICEPS_EXTENSION',
    name: 'OVERHEAD_DUMBBELL_TRICEPS_EXTENSION',
    proven: true,
  },
  { words: ['farmer'], category: 'CARRY', name: 'FARMERS_WALK', proven: true },
  { words: ['shrug'], category: 'SHRUG', name: 'DUMBBELL_SHRUG', proven: true },
  { words: ['pull up'], category: 'PULL_UP', name: 'PULL_UP', proven: true },
  { words: ['plank'], category: 'PLANK', name: 'PLANK', proven: true },
];

/** How sure the names sent to Garmin have to be; one it refuses makes it refuse the whole workout. */
export type NameTrust = 'published' | 'proven' | 'none';

type Named = Pick<SessionExercise, 'exerciseId' | 'name'>;

const wordsOf = ({ exerciseId, name }: Named) =>
  `${exerciseId ?? ''} ${name}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ');

export function garminExercise(
  exercise: Named,
  trust: NameTrust = 'published',
): { category: string; name: string | null } {
  const words = wordsOf(exercise);
  const category =
    categories.find(([, keys]) => keys.some((key) => words.includes(key)))?.[0] ?? 'UNKNOWN';
  if (trust === 'none') return { category, name: null };
  const match = exact.find(
    (entry) =>
      entry.category === category &&
      (trust === 'published' || entry.proven) &&
      entry.words.some((word) => words.includes(word)),
  );
  return { category, name: match?.name ?? null };
}

/** Garmin gets no weight for these: bells used as handles add no load. */
export function isBodyweight(exercise: Named & { weights: number }): boolean {
  if (exercise.exerciseId === 'kb-push-up') return true;
  const known = exercise.exerciseId ? inCatalog(exercise.exerciseId) : undefined;
  return (known?.weights ?? exercise.weights) === 0;
}
