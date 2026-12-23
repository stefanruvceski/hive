// What the five home-screen widgets and the workout notification say. Pure: plain texts and
// numbers, because a widget is drawn outside the app and can compute nothing.
import { analyzeDay, analyzeWeek, type DayStatus, verdictFor } from './analysis';
import { dateShort, dayShort, mondayOf } from './days';
import { type HealthData, planFor } from './health-data';
import { formatDuration, formatHours, formatKg, formatShort, formatSigned } from './numbers';
import { weightPerWeek, weightTrend } from './progress';
import { recoveryOn } from './recovery';
import { currentSet, workingSets } from './strength';
import { goalsOf, ringsOn } from './targets';
import { isRest, isStrength, type Session } from './types';

export type Bar = { title: string; label: string; share: number };

export type WidgetContent = {
  today: { over: string; title: string; line: string; action: string | null };
  rings: { title: string; bars: Bar[] };
  week: {
    title: string;
    days: { letter: string; mark: string; state: DayStatus; today: boolean }[];
    bars: Bar[];
  };
  recovery: { title: string; word: string; line: string };
  weight: { title: string; value: string; line: string };
};

const marks: Record<DayStatus, string> = {
  done: '✓',
  missed: '✕',
  open: '○',
  upcoming: '·',
  rest: '–',
};
const words = { good: 'Good', normal: 'Normal', low: 'Low' };

export function widgetContent(data: HealthData, today: string): WidgetContent {
  const plan = planFor(data, today);
  const day = analyzeDay(data, today, today);
  const recovery = recoveryOn(data, today);
  const monday = mondayOf(today);
  const { days, summary } = analyzeWeek(data, monday, today);
  const trend = weightTrend(data.weights);
  const perWeek = weightPerWeek(trend, today);
  const latest = data.weights.at(-1);
  const over = `${dayShort(today)} ${dateShort(today)}`;
  const done = day.status === 'done';
  const night = recovery?.day.sleepSeconds ?? null;

  return {
    today: {
      over,
      title: plan?.title ?? 'Rest',
      line: done
        ? (verdictFor(data, day)?.headline ?? 'Done')
        : plan && !isRest(plan.kind)
          ? `At ${plan.time}${plan.sauna ? ', then sauna' : ''}`
          : 'Rest and recover',
      action: !done && plan && isStrength(plan.kind) ? 'Start workout' : null,
    },
    rings: {
      title: `Rings, ${over}`,
      bars: ringsOn(data, today, today).map(({ title, label, share }) => ({
        title,
        label,
        share: Math.min(1, share),
      })),
    },
    week: {
      title: `${summary.done} of ${summary.planned} done this week`,
      days: days.map((entry) => ({
        letter: dayShort(entry.date).slice(0, 1),
        mark: marks[entry.status],
        state: entry.status,
        today: entry.date === today,
      })),
      bars: goalsOf(data, monday, today)
        .filter((goal) => goal.kind !== 'plan')
        .slice(0, 2)
        .map(({ title, label, share }) => ({ title, label, share: Math.min(1, share) })),
    },
    recovery: {
      title: `Recovery, ${over}`,
      word: recovery ? words[recovery.readiness] : 'No data',
      line: recovery
        ? [
            recovery.day.hrv === null ? null : `HRV ${Math.round(recovery.day.hrv)}`,
            recovery.day.restingHr === null ? null : `HR ${Math.round(recovery.day.restingHr)}`,
            night === null ? null : formatHours(night),
          ]
            .filter(Boolean)
            .join(' · ')
        : 'Arrives after the morning sync',
    },
    weight: {
      title: latest ? `Weight, ${dateShort(latest.date)}` : 'Weight',
      value: latest ? formatKg(latest.kg) : '–',
      line:
        perWeek === null ? 'Weigh in a few times a week' : `${formatSigned(perWeek, 'kg')} a week`,
    },
  };
}

export type LiveContent = {
  title: string;
  /** "Set 2 of 3 · 16 kg × 10" */
  line: string;
  /** "Rest until 18:42" */
  rest: string;
  progress: number;
  canTick: boolean;
};

/** The set that is up, for the notification of a workout going on. */
export function liveContent(session: Session, restUntil: string | null): LiveContent {
  const position = currentSet(session.exercises);
  const sets = session.exercises.flatMap((exercise) => exercise.sets);
  const progress = sets.length === 0 ? 0 : sets.filter((set) => set.done).length / sets.length;
  const exercise = position ? session.exercises[position.exercise] : undefined;
  const set = position ? exercise?.sets[position.set] : undefined;
  if (!position || !exercise || !set) {
    return {
      title: session.title,
      line: 'All sets done. Finish it in Hive.',
      rest: '',
      progress,
      canTick: false,
    };
  }
  // Counted like on the screen, where warm-ups have no number.
  const number = exercise.sets.slice(0, position.set + 1).filter((entry) => !entry.warmup).length;
  const amount = exercise.timed ? formatDuration(set.reps) : `${set.reps} reps`;
  const weight = set.kg > 0 ? `${formatShort(set.kg)} kg × ` : '';
  return {
    title: exercise.name,
    line: `${set.warmup ? 'Warm-up' : `Set ${number} of ${workingSets(exercise).length}`} · ${weight}${amount}`,
    rest: restUntil ? `Rest until ${restUntil}` : '',
    progress,
    canTick: true,
  };
}
