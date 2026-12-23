// A planned strength workout for the watch, as Garmin Connect's workout service takes it.
import { garminExercise, isBodyweight, type NameTrust } from './garmin-exercises';
import type { Session, SessionExercise, SetEntry } from './types';

type Json = Record<string, unknown>;

const sport = { sportTypeId: 5, sportTypeKey: 'strength_training' };
const warmupStep = { stepTypeId: 1, stepTypeKey: 'warmup' };
const cooldownStep = { stepTypeId: 2, stepTypeKey: 'cooldown' };
const workStep = { stepTypeId: 3, stepTypeKey: 'interval' };
const restStep = { stepTypeId: 5, stepTypeKey: 'rest' };
const repeatStep = { stepTypeId: 6, stepTypeKey: 'repeat' };
const byTime = { conditionTypeId: 2, conditionTypeKey: 'time' };
const byReps = { conditionTypeId: 10, conditionTypeKey: 'reps' };
const kilogram = { unitId: 8, unitKey: 'kilogram', factor: 1000 };

export function garminWorkout(
  session: Session,
  restSeconds: number,
  trust: NameTrust = 'published',
): Json {
  let order = 0;
  const step = (stepType: Json, endCondition: Json, endConditionValue: number, more: Json = {}) => {
    order += 1;
    return {
      type: 'ExecutableStepDTO',
      stepOrder: order,
      stepType,
      endCondition,
      endConditionValue,
      ...more,
    };
  };
  const setStep = (exercise: SessionExercise, set: SetEntry) => {
    const { category, name } = garminExercise(exercise, trust);
    const kg = isBodyweight(exercise) ? 0 : set.kg;
    // The watch knows no sides.
    const note = [
      exercise.name,
      set.warmup ? 'warm-up' : null,
      exercise.perSide ? 'per side' : null,
    ];
    return step(
      set.warmup ? warmupStep : workStep,
      exercise.timed ? byTime : byReps,
      Math.max(1, set.reps),
      {
        category,
        ...(name ? { exerciseName: name } : {}),
        ...(kg > 0 ? { weightValue: kg, weightUnit: kilogram } : {}),
        description: note.filter(Boolean).join(' · '),
      },
    );
  };
  const rest = () => step(restStep, byTime, restSeconds);

  const exerciseSteps = (exercise: SessionExercise): Json[] => {
    const warmups = exercise.sets.filter((set) => set.warmup).map((set) => setStep(exercise, set));
    const work = exercise.sets.filter((set) => !set.warmup);
    const [first] = work;
    if (!first) return warmups;
    const same = work.every((set) => set.kg === first.kg && set.reps === first.reps);
    if (!same || work.length === 1) {
      return [...warmups, ...work.flatMap((set) => [setStep(exercise, set), rest()])];
    }
    order += 1;
    return [
      ...warmups,
      {
        type: 'RepeatGroupDTO',
        stepOrder: order,
        stepType: repeatStep,
        numberOfIterations: work.length,
        smartRepeat: false,
        workoutSteps: [setStep(exercise, first), rest()],
      },
    ];
  };

  const steps = session.exercises.flatMap(exerciseSteps);
  if (session.saunaMinutes > 0) {
    steps.push(
      step(cooldownStep, byTime, session.saunaMinutes * 60, {
        description: `Sauna ${session.saunaMinutes} min`,
      }),
    );
  }
  return {
    workoutName: session.title.slice(0, 80),
    description:
      `From Hive: ${session.exercises.map((exercise) => exercise.name).join(', ')}`.slice(0, 500),
    sportType: sport,
    workoutSegments: [{ segmentOrder: 1, sportType: sport, workoutSteps: steps }],
  };
}
