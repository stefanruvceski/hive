// Puts the sets ticked off on the phone into the strength activity the watch recorded, so Garmin
// Connect shows the real exercises, reps and weights. The watch keeps what only it knows: when each
// set started, how long it took, and the rests in between.
import { type Json, number, object, objects } from '@/utils/json';

import { garminExercise, isBodyweight, type NameTrust } from './garmin-exercises';
import { sum } from './numbers';
import type { Session, SessionExercise, SetEntry } from './types';

export type MergedSets = {
  /** What is sent back to Garmin. */
  body: { activityId: unknown; exerciseSets: Json[] };
  /** Sets on the phone, on the watch, and the ones that got the watch's timing. */
  phone: number;
  watch: number;
  paired: number;
  workSeconds: number;
  restSeconds: number;
  rests: number;
};

type PhoneSet = { exercise: SessionExercise; set: SetEntry };

/** Everything ticked off, in order; a workout nobody ticked counts whole. */
function phoneSets(session: Session): PhoneSet[] {
  const all = session.exercises.flatMap((exercise) =>
    exercise.sets.filter((set) => set.reps > 0).map((set) => ({ exercise, set })),
  );
  const done = all.filter(({ set }) => set.done);
  return done.length > 0 ? done : all;
}

function fields({ exercise, set }: PhoneSet, trust: NameTrust): Json {
  const { category, name } = garminExercise(exercise, trust);
  return {
    // Holds and carries are measured in time, which the watch has.
    ...(exercise.timed ? {} : { repetitionCount: set.reps }),
    weight: isBodyweight(exercise) ? 0 : set.kg * 1000,
    exercises: [{ category, name, probability: 100 }],
  };
}

const isActive = (set: Json) => set['setType'] === 'ACTIVE';
/** The sets the watch itself recorded: ones Hive added in an earlier copy have no start. */
const ofWatch = (sets: readonly Json[]): readonly Json[] => {
  const started = sets.filter((set) => typeof set['startTime'] === 'string');
  return started.length > 0 ? started : sets;
};
const seconds = (sets: readonly Json[]) =>
  Math.round(sum(sets.map((s) => number(s['duration']) ?? 0)));

/**
 * The watch's sets are paired with the phone's in order. Watch sets left over (a false start) are
 * dropped; phone sets left over are added at the end, without timing.
 */
export function mergeSets(
  /** Garmin's answer for `/activity/{id}/exerciseSets`. */
  answer: unknown,
  activityId: number,
  session: Session,
  trust: NameTrust = 'published',
): MergedSets {
  const watch = object(answer);
  const recorded = objects(watch['exerciseSets']);
  const phone = phoneSets(session);
  const active = recorded.filter(isActive);
  const rests = recorded.filter((set) => set['setType'] === 'REST');
  let next = 0;
  const merged = recorded.flatMap((set) => {
    if (!isActive(set)) return [set];
    const mine = phone[next];
    next += 1;
    return mine ? [{ ...set, ...fields(mine, trust) }] : [];
  });
  const added = phone.slice(active.length).map((mine) => ({
    setType: 'ACTIVE',
    ...(mine.exercise.timed ? { duration: mine.set.reps } : {}),
    ...fields(mine, trust),
  }));
  return {
    body: { activityId: watch['activityId'] ?? activityId, exerciseSets: [...merged, ...added] },
    phone: phone.length,
    watch: active.length,
    paired: Math.min(phone.length, active.length),
    workSeconds: seconds(ofWatch(active)),
    restSeconds: seconds(rests),
    rests: rests.length,
  };
}

/** The day's newest strength activity in Garmin's list. */
export function strengthActivityId(list: unknown): number | null {
  const strength = objects(list)
    .filter((row) => String(object(row['activityType'])['typeKey'] ?? '').includes('strength'))
    .sort((a, b) =>
      String(b['startTimeLocal'] ?? '') < String(a['startTimeLocal'] ?? '') ? -1 : 1,
    );
  const id = Number(strength[0]?.['activityId']);
  return Number.isFinite(id) && id > 0 ? id : null;
}

/** What the phone says after a copy. */
export function mergeSummary(merged: MergedSets): string {
  const extra = merged.phone - merged.paired;
  const dropped = merged.watch - merged.paired;
  if (extra > 0) return `${merged.phone} sets copied, ${extra} of them without the watch’s timing.`;
  if (dropped > 0) {
    return `${merged.phone} sets copied. The watch had ${dropped} more, which were left out.`;
  }
  return `All ${merged.phone} sets copied, with the watch’s timing and heart rate.`;
}
