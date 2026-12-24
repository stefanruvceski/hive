// Ready kettlebell workouts against the clock, and how the timer goes through them.
import type { DayKind, Session } from '../domain/types';

export type Station = {
  exerciseId: string;
  /** Reps (each side for a one-sided exercise); 0 = as many as the time allows. */
  reps: number;
  /** Which of the user's bells to suggest. */
  load: 'light' | 'medium' | 'heavy';
};

export type ReadyWorkout = {
  id: string;
  title: string;
  about: string;
  level: 1 | 2 | 3;
  kind: DayKind;
  stations: readonly Station[];
} & (
  | { style: 'emom'; minutes: number }
  | { style: 'amrap'; minutes: number }
  | { style: 'intervals'; rounds: number; work: number; rest: number }
  | { style: 'complex'; rounds: number; rest: number }
);

const at = (exerciseId: string, reps: number, load: Station['load'] = 'medium'): Station => ({
  exerciseId,
  reps,
  load,
});

export const styleNames: Record<ReadyWorkout['style'], string> = {
  emom: 'EMOM',
  amrap: 'AMRAP',
  intervals: 'Intervals',
  complex: 'Complex',
};

export const styleAbout: Record<ReadyWorkout['style'], string> = {
  emom: 'Every minute on the minute: do the reps, rest for what is left of the minute.',
  amrap: 'As many rounds as possible before the time runs out, at a pace you can hold.',
  intervals: 'Work and rest by the clock, one exercise after the other.',
  complex: 'All exercises in a row without putting the bell down, then rest.',
};

export const readyWorkouts: readonly ReadyWorkout[] = [
  {
    id: 'simple-swings',
    title: 'Simple swings',
    about: 'Ten strong swings every minute. The best place to start.',
    level: 1,
    kind: 'strength-legs',
    style: 'emom',
    minutes: 10,
    stations: [at('kb-swing', 10)],
  },
  {
    id: 'swing-goblet',
    title: 'Swing and squat',
    about: 'Hips one minute, legs the next.',
    level: 1,
    kind: 'strength-legs',
    style: 'emom',
    minutes: 16,
    stations: [at('kb-swing', 15), at('kb-goblet-squat', 8)],
  },
  {
    id: 'clean-press-ladder',
    title: 'Clean and press',
    about: 'Five clean and presses on each side, every other minute.',
    level: 2,
    kind: 'strength-shoulders',
    style: 'emom',
    minutes: 20,
    stations: [at('kb-clean-press', 5), at('kb-row', 8)],
  },
  {
    id: 'snatch-ten',
    title: 'Ten minutes of snatches',
    about: 'Five snatches a side each minute: a hundred in all.',
    level: 3,
    kind: 'strength-shoulders',
    style: 'emom',
    minutes: 10,
    stations: [at('kb-snatch', 5, 'light')],
  },
  {
    id: 'full-body-20',
    title: 'Full body in 20',
    about: 'Hinge, squat, press and row, round and round.',
    level: 1,
    kind: 'strength-upper',
    style: 'amrap',
    minutes: 20,
    stations: [
      at('kb-swing', 15),
      at('kb-goblet-squat', 10),
      at('kb-press', 6, 'light'),
      at('kb-row', 8),
    ],
  },
  {
    id: 'legs-15',
    title: 'Legs in 15',
    about: 'Short, simple and very warm.',
    level: 2,
    kind: 'strength-legs',
    style: 'amrap',
    minutes: 15,
    stations: [
      at('kb-goblet-squat', 12),
      at('kb-lunge-reverse', 8),
      at('kb-swing', 20),
      at('kb-calf-raise', 15, 'heavy'),
    ],
  },
  {
    id: 'push-pull-12',
    title: 'Push and pull',
    about: 'Chest and back take turns, so neither has to stop.',
    level: 1,
    kind: 'strength-upper',
    style: 'amrap',
    minutes: 12,
    stations: [at('kb-push-up', 10, 'light'), at('kb-row', 10), at('kb-floor-press', 8)],
  },
  {
    id: 'swing-tabata',
    title: 'Swing tabata',
    about: 'Twenty seconds flat out, ten to breathe. Four minutes that count.',
    level: 2,
    kind: 'strength-legs',
    style: 'intervals',
    rounds: 8,
    work: 20,
    rest: 10,
    stations: [at('kb-swing', 0)],
  },
  {
    id: 'engine-24',
    title: 'Engine',
    about: 'Forty seconds on, twenty off, six exercises, four times.',
    level: 2,
    kind: 'strength-upper',
    style: 'intervals',
    rounds: 4,
    work: 40,
    rest: 20,
    stations: [
      at('kb-swing', 0),
      at('kb-push-up', 0, 'light'),
      at('kb-goblet-squat', 0),
      at('kb-row-gorilla', 0),
      at('kb-high-pull', 0),
      at('kb-plank-pull-through', 0, 'light'),
    ],
  },
  {
    id: 'core-circuit',
    title: 'Core circuit',
    about: 'Everything between the shoulders and the hips.',
    level: 1,
    kind: 'strength-shoulders',
    style: 'intervals',
    rounds: 3,
    work: 40,
    rest: 20,
    stations: [
      at('kb-russian-twist', 0, 'light'),
      at('kb-dead-bug', 0, 'light'),
      at('kb-side-bend', 0),
      at('kb-halo', 0, 'light'),
      at('kb-carry-suitcase', 0),
    ],
  },
  {
    id: 'armor',
    title: 'Armor building',
    about: 'Two cleans, one press, three front squats with two bells. Rest and repeat.',
    level: 3,
    kind: 'strength-upper',
    style: 'complex',
    rounds: 10,
    rest: 60,
    stations: [at('kb-clean-double', 2), at('kb-press-double', 1), at('kb-front-squat-double', 3)],
  },
  {
    id: 'one-bell-flow',
    title: 'One bell, one side',
    about: 'Swing, clean, press, squat and lunge on one side, then the other.',
    level: 2,
    kind: 'strength-legs',
    style: 'complex',
    rounds: 5,
    rest: 90,
    stations: [
      at('kb-swing-one-arm', 5),
      at('kb-clean', 5),
      at('kb-press', 5),
      at('kb-front-squat', 5),
      at('kb-lunge-rack', 5),
    ],
  },
  {
    id: 'get-up-practice',
    title: 'Get-up practice',
    about: 'One slow get-up on each side every two minutes. Quality only.',
    level: 2,
    kind: 'strength-shoulders',
    style: 'complex',
    rounds: 5,
    rest: 45,
    stations: [at('kb-turkish-get-up', 1), at('kb-windmill', 3, 'light')],
  },
];

/**
 * Whether a logged session was a ready workout. Sessions keep no id of it, only its title, so a
 * workout that gets a new title here stops being recognized in the history.
 */
export const isReadySession = ({ kind, title }: Pick<Session, 'kind' | 'title'>): boolean =>
  readyWorkouts.some((workout) => workout.kind === kind && workout.title === title);

export const findReady = (id: string): ReadyWorkout | undefined =>
  readyWorkouts.find((workout) => workout.id === id);

/** One stretch of the timer. `seconds` null = until the user says "done". */
export type Stretch = {
  kind: 'work' | 'rest';
  station: number;
  round: number;
  seconds: number | null;
};

/** The timer's stretches; an AMRAP has none, it is one clock with laps. */
export function stretchesOf(workout: ReadyWorkout): Stretch[] {
  const stations = workout.stations.length;
  if (workout.style === 'amrap') return [];
  if (workout.style === 'emom') {
    return Array.from({ length: workout.minutes }, (_, minute) => ({
      kind: 'work',
      station: minute % stations,
      round: Math.floor(minute / stations),
      seconds: 60,
    }));
  }
  const { rounds, rest } = workout;
  const work = workout.style === 'intervals' ? workout.work : null;
  const stretches: Stretch[] = [];
  for (let round = 0; round < rounds; round += 1) {
    for (let station = 0; station < stations; station += 1) {
      stretches.push({ kind: 'work', station, round, seconds: work });
      const last = round === rounds - 1 && station === stations - 1;
      const pause = work === null ? station === stations - 1 : true;
      if (pause && !last) stretches.push({ kind: 'rest', station, round, seconds: rest });
    }
  }
  return stretches;
}

/** Roughly how long it takes, in minutes. */
export function readyMinutes(workout: ReadyWorkout): number {
  if (workout.style === 'emom' || workout.style === 'amrap') return workout.minutes;
  // About three seconds for a rep; one-sided exercises are done twice.
  const byHand = workout.stations.reduce((total, station) => total + station.reps * 5, 0);
  const seconds = stretchesOf(workout).reduce(
    (total, stretch) => total + (stretch.seconds ?? byHand / workout.stations.length),
    0,
  );
  return Math.max(1, Math.round(seconds / 60));
}

/** The bell to suggest for a station. */
export function bellFor(load: Station['load'], bells: readonly number[]): number {
  const share = { light: 0.17, medium: 0.34, heavy: 0.67 }[load];
  return bells[Math.round((bells.length - 1) * share)] ?? 0;
}
