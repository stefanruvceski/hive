// How a workout went against what was planned.
import { average, clamp, formatDistance, formatDuration, formatMinutes } from './numbers';
import type { Targets } from './prefs';
import { type Activity, type Interval, pacePer100, pacePerKm } from './types';

export type Level = 'good' | 'ok' | 'warn';
export type Verdict = { level: Level; headline: string; lines: string[]; tip?: string };

const bpm = (hr: number | null) => (hr === null ? '–' : String(Math.round(hr)));

export function easySwimVerdict(swim: Activity, targets: Targets): Verdict {
  const pace = pacePer100(swim);
  const stopped = swim.elapsedSeconds - swim.seconds;
  const lines = [
    `${formatDistance(swim.meters)} in ${formatDuration(swim.seconds)}${pace ? ` · ${formatDuration(pace)}/100 m` : ''}`,
    `HR avg ${bpm(swim.averageHr)}, max ${bpm(swim.maxHr)}`,
  ];
  if (stopped > 120) lines.push(`Stops of about ${Math.round(stopped / 60)} min in total`);

  if (swim.meters < targets.easySwimMeters * 0.95) {
    return {
      level: 'warn',
      headline: `Shorter than planned: ${formatDistance(swim.meters)} of ${formatDistance(targets.easySwimMeters)}`,
      lines,
    };
  }
  if ((swim.averageHr ?? 0) > targets.easySwimMaxHr) {
    return {
      level: 'warn',
      headline: `Too hard for an easy day: avg HR ${bpm(swim.averageHr)}, target ${targets.easySwimMaxHr}`,
      lines,
      tip: `You should be able to hold a conversation. Lengthen the glide until the average drops under ${targets.easySwimMaxHr}.`,
    };
  }
  if (stopped > 180) {
    return {
      level: 'ok',
      headline: 'Done, but with stops',
      lines,
      tip: 'Slower without stopping beats faster with breaks.',
    };
  }
  return { level: 'good', headline: 'Easy and continuous, spot on', lines };
}

/** Seconds above `hr`, counted from the zones that start there or higher. */
function secondsAbove({ details }: Activity, hr: number): number | null {
  const { zoneSeconds, zoneLimits } = details;
  if (!zoneSeconds?.length || !zoneLimits?.length) return null;
  return zoneSeconds.reduce(
    (total, seconds, zone) =>
      zone > 0 && (zoneLimits[zone - 1] ?? 0) >= hr ? total + seconds : total,
    0,
  );
}

export function runVerdict(run: Activity, targets: Targets): Verdict {
  const { runHrLow, runHrHigh, runHrCeiling } = targets;
  const minutes = run.seconds / 60;
  const pace = pacePerKm(run);
  const lines = [
    `${formatDistance(run.meters)} in ${formatDuration(run.seconds)}${pace ? ` · ${formatDuration(pace)}/km` : ''}`,
    `HR avg ${bpm(run.averageHr)}, max ${bpm(run.maxHr)} · target ${runHrLow}–${runHrHigh}`,
  ];
  const above = secondsAbove(run, runHrCeiling);
  if (above !== null && above >= 60) {
    lines.push(`Over ${runHrCeiling} bpm for about ${formatMinutes(above)}`);
  }
  if (run.averageHr !== null && run.averageHr > runHrHigh) {
    const slower = clamp(Math.round((run.averageHr - runHrHigh) * 3), 5, 45);
    const suggested = pace ? `, about ${formatDuration(pace + slower)}/km` : '';
    return {
      level: 'warn',
      headline: `Too hard for a moderate run: avg HR ${bpm(run.averageHr)}`,
      lines,
      tip: `Slow down by about ${slower} s/km${suggested}, and keep HR under ${runHrHigh}.`,
    };
  }
  if (minutes < targets.runMinMinutes - 2) {
    return { level: 'ok', headline: `Shorter than planned: ${Math.round(minutes)} min`, lines };
  }
  if (run.averageHr !== null && run.averageHr < runHrLow) {
    return {
      level: 'ok',
      headline: `Easier than planned: avg HR ${bpm(run.averageHr)}`,
      lines,
      tip: `You can go a little faster: the target is ${runHrLow}–${runHrHigh}.`,
    };
  }
  if (minutes > targets.runMaxMinutes + 5) {
    return { level: 'ok', headline: `Longer than planned: ${Math.round(minutes)} min`, lines };
  }
  if (run.averageHr === null) return { level: 'ok', headline: 'Done, without heart rate', lines };
  return { level: 'good', headline: 'Moderate effort, nailed it', lines };
}

export const workReps = (intervals: readonly Interval[]): Interval[] =>
  intervals.filter((rep) => rep.type.toUpperCase() === 'WORK' && rep.meters > 0 && rep.seconds > 0);

const to25 = (meters: number) => Math.max(25, Math.round(meters / 25) * 25);

/**
 * The reps of the most common distance (±15%). A long warm-up, a cool-down or a stray 50 would
 * spoil the comparison of pace.
 */
export function mainSet(reps: readonly Interval[]): Interval[] {
  if (reps.length < 2) return [...reps];
  const counts = new Map<number, number>();
  for (const { meters } of reps) counts.set(to25(meters), (counts.get(to25(meters)) ?? 0) + 1);
  const [common = 0] = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0] ?? [];
  return reps.filter(({ meters }) => Math.abs(meters - common) <= common * 0.15);
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

export function intenseSwimVerdict(swim: Activity, intervals: readonly Interval[] | null): Verdict {
  const lines = [`${formatDistance(swim.meters)} in total · max HR ${bpm(swim.maxHr)}`];
  const all = workReps(intervals ?? []);
  const reps = mainSet(all);
  if (reps.length < 2) {
    const why = intervals
      ? 'intervals.icu found no reps in this swim.'
      : 'Open the day to compare the reps.';
    return { level: 'ok', headline: 'Done', lines: [...lines, why] };
  }
  const paces = reps.map((rep) => rep.seconds / (rep.meters / 100));
  const meters = to25(average(reps.map((rep) => rep.meters)) ?? 0);
  // Medians: one glide counted as a rep must not swing the verdict.
  const half = Math.floor(paces.length / 2);
  const start = median(paces.slice(0, half));
  const fade = ((median(paces.slice(half)) - start) / start) * 100;
  const others = all.filter((rep) => !reps.includes(rep));
  const skipped = others.length
    ? ` (without ${others.map((rep) => `${Math.round(rep.meters)} m`).join(', ')})`
    : '';
  lines.push(
    `Main set ${reps.length} × ${meters} m · ${formatDuration(median(paces))}/100 m${skipped}`,
    `Second half ${Math.abs(Math.round(fade))}% ${fade >= 0 ? 'slower' : 'faster'}`,
  );
  if (fade > 10) {
    return {
      level: 'warn',
      headline: 'The pace fades',
      lines,
      tip:
        meters > 25
          ? 'Start at about 95% so you can hold the pace, or rest longer. If you fade inside a rep, swim shorter ones.'
          : 'Start at about 95%, or take a few more seconds between reps.',
    };
  }
  return fade > 5
    ? { level: 'ok', headline: 'The pace fades a little', lines }
    : { level: 'good', headline: 'Even reps, excellent', lines };
}
