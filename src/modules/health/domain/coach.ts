// What the AI coach is asked, and how its answer is kept. Pure; data/coach-client.ts sends it.
import { analyzeDay, analyzeWeek, type DayResult, verdictFor } from './analysis';
import { addDays, dayShort, mondayOf, weekOf, weekRange } from './days';
import { type HealthData, isLogged, planFor, planOfWeek } from './health-data';
import {
  average,
  formatDuration,
  formatHours,
  formatNumber,
  formatShort,
  formatSpan,
  present,
} from './numbers';
import { weightPerWeek, weightTrend } from './progress';
import { averageOf, recoveryOn } from './recovery';
import { nightStats, shareOf, sleepDebt } from './sleep';
import { doneExercises, sessionRecords, sessionVolume, topKg, workingSets } from './strength';
import { goalsOf, ringsOn } from './targets';
import { type Activity, isRun, isSwim, pacePer100, pacePerKm, type Session } from './types';

export type CoachKind = 'week' | 'day';

const voice =
  'You are a concise, practical endurance and kettlebell strength coach. The athlete follows a ' +
  'weekly plan (swims, a run, three kettlebell strength days with sauna) and tracks recovery with ' +
  'a Garmin watch. Write in English, plain text, no markdown. Use exactly three short sections, ' +
  'each starting on its own line with its label and a colon, then short lines starting with "• ". ' +
  'Refer to the actual numbers. Never give medical advice.';

export const coachInstructions: Record<CoachKind, string> = {
  week:
    `${voice} The labels are "Went well:", "Change:" and "Next week:", with 2–3 lines each. Under ` +
    '"Next week:" suggest concrete changes to the plan (days, intensity, bells, sauna) only when the ' +
    'data supports them; otherwise say to keep it. Stay under 170 words.',
  day:
    `${voice} The labels are "Yesterday:", "Today:" and "Watch:", with 1–3 lines each. Judge ` +
    'yesterday against its plan. For today give concrete advice for the planned workout after last ' +
    'night’s recovery (bells, reps, pace or heart rate, sauna); something easier only when recovery ' +
    'is clearly low. Under "Watch:" name one trend worth keeping an eye on, or say all is steady. ' +
    'Stay under 120 words.',
};

const joined = (parts: readonly (string | null | false | undefined)[], by = ', ') =>
  parts.filter(Boolean).join(by);
const rounded = (value: number | null) => (value === null ? null : Math.round(value));
const maybe = (value: number | null, text: (value: number) => string) =>
  value === null ? null : text(value);

function activityLine(activity: Activity): string {
  return joined([
    activity.type,
    formatDuration(activity.seconds),
    activity.meters > 0 && `${Math.round(activity.meters)} m`,
    isRun(activity.type) && maybe(pacePerKm(activity), (pace) => `${formatDuration(pace)}/km`),
    isSwim(activity.type) && maybe(pacePer100(activity), (p) => `${formatDuration(p)}/100 m`),
    maybe(rounded(activity.averageHr), (hr) => `avg HR ${hr}`),
    maybe(rounded(activity.maxHr), (hr) => `max HR ${hr}`),
    maybe(rounded(activity.load), (load) => `load ${load}`),
  ]);
}

function sessionLine(data: HealthData, session: Session): string {
  const records = new Set(
    sessionRecords(data.sessions, session).map(({ exercise }) => exercise.id),
  );
  const exercises = doneExercises(session).map((exercise) => {
    const record = records.has(exercise.id) ? ' (record)' : '';
    const reps = workingSets(exercise)
      .map((set) => set.reps)
      .join('/');
    return `${exercise.name} ${formatShort(topKg(exercise))} kg x ${reps}${exercise.timed ? ' s' : ''}${record}`;
  });
  const sauna = session.saunaMinutes > 0 ? `; sauna ${session.saunaMinutes} min` : '';
  return `strength ${formatNumber(sessionVolume(session))} kg in total: ${exercises.join('; ')}${sauna}`;
}

const statusWords: Record<DayResult['status'], string> = {
  done: 'done',
  missed: 'MISSED',
  rest: 'rest',
  open: 'today, not done yet',
  upcoming: 'upcoming',
};

function dayLine(data: HealthData, day: DayResult): string {
  const verdict = verdictFor(data, day);
  return joined(
    [
      `${dayShort(day.date)} ${day.date}: ${day.plan?.title ?? 'no plan'}, ${statusWords[day.status]}`,
      day.byHand && 'checked off by hand, no watch data',
      verdict && `verdict: ${verdict.headline}`,
      ...[...day.matched, ...day.extra].map((activity) => `watch: ${activityLine(activity)}`),
      day.session && isLogged(day.session) && sessionLine(data, day.session),
    ],
    ' | ',
  );
}

function weightLine(data: HealthData, today: string): string | null {
  const trend = weightTrend(data.weights);
  const perWeek = weightPerWeek(trend, today);
  const now = trend.at(-1);
  if (perWeek === null || !now) return null;
  const goal = data.prefs.targets.weightGoalKg;
  return `Weight ${formatShort(now.kg)} kg, trend ${perWeek > 0 ? '+' : ''}${perWeek.toFixed(2)} kg a week${goal ? `, goal ${formatShort(goal)} kg` : ''}.`;
}

function lastNight(data: HealthData, today: string): string {
  const night = data.nightOn.get(today);
  const wellness = data.wellnessOn.get(today);
  const recovery = recoveryOn(data, today);
  const stats = night ? nightStats(night) : null;
  const usual = (value: number | null | undefined) =>
    value ? ` (usually ${Math.round(value)})` : '';
  const slept = stats
    ? `slept ${formatSpan(stats.asleep)} (score ${stats.score}, deep ${Math.round(shareOf(stats, 'deep'))}%, REM ${Math.round(shareOf(stats, 'rem'))}%, ${stats.awakenings} awakenings)`
    : maybe(wellness?.sleepSeconds ?? null, (seconds) => `slept ${formatHours(seconds)}`);
  const line = joined([
    slept,
    maybe(rounded(wellness?.hrv ?? null), (hrv) => `HRV ${hrv} ms${usual(recovery?.hrvBaseline)}`),
    maybe(
      rounded(wellness?.restingHr ?? null),
      (hr) => `resting HR ${hr}${usual(recovery?.restingBaseline)}`,
    ),
    recovery && `readiness ${recovery.readiness}`,
  ]);
  return `Last night: ${line || 'no recovery data yet'}.`;
}

const targetsLine = (data: HealthData, monday: string, today: string) =>
  `Weekly targets: ${goalsOf(data, monday, today)
    .map((goal) => `${goal.title} ${goal.label}`)
    .join(', ')}.`;

export function dayPrompt(data: HealthData, today: string): string {
  const plan = planFor(data, today);
  const monday = mondayOf(today);
  const yesterday = addDays(today, -1);
  const { done, planned } = analyzeWeek(data, monday, today).summary;
  const debt = sleepDebt(data.nights, today, data.prefs.targets.sleepHours);
  const trend = [5, 4, 3, 2, 1].flatMap((back) => {
    const day = data.wellnessOn.get(addDays(today, -back));
    if (!day) return [];
    const line = joined(
      [
        maybe(day.sleepSeconds, (seconds) => `sleep ${formatHours(seconds)}`),
        maybe(rounded(day.hrv), (hrv) => `HRV ${hrv}`),
        maybe(rounded(day.restingHr), (hr) => `RHR ${hr}`),
      ],
      ' ',
    );
    return line ? [`${dayShort(day.date)} ${line}`] : [];
  });
  return joined(
    [
      `Today is ${dayShort(today)} ${today}. Plan: ${plan ? `${plan.title} at ${plan.time}${plan.sauna ? ' + sauna' : ''}` : 'rest'}${data.deloadWeeks.has(monday) ? ' (lighter week, about 70% bells)' : ''}.`,
      lastNight(data, today),
      `Yesterday: ${dayLine(data, analyzeDay(data, yesterday, today))}`,
      `Yesterday's rings: ${ringsOn(data, yesterday, today)
        .map((ring) => `${ring.title} ${ring.label}${ring.reached ? ' (closed)' : ''}`)
        .join(', ')}.`,
      'The four days before:',
      ...[2, 3, 4, 5].map(
        (back) => `- ${dayLine(data, analyzeDay(data, addDays(today, -back), today))}`,
      ),
      trend.length > 0 && `Recovery: ${trend.join('; ')}.`,
      debt > 0 && `Sleep debt over 7 days: ${formatSpan(debt)}.`,
      `This week so far: ${done} of ${planned} planned workouts done.`,
      targetsLine(data, monday, today),
      weightLine(data, today),
    ],
    '\n',
  );
}

export function weekPrompt(data: HealthData, monday: string, today: string): string {
  const { days, summary } = analyzeWeek(data, monday, today);
  const last = analyzeWeek(data, addDays(monday, -7), today).summary;
  const sunday = addDays(monday, 6);
  const next = addDays(monday, 7);
  const field = (
    name: 'hrv' | 'sleepSeconds' | 'restingHr',
    text: (value: number) => string,
  ): string | null => {
    const now = averageOf(data, monday, sunday, name);
    const before = averageOf(data, addDays(monday, -28), addDays(monday, -1), name);
    return now === null ? null : `${text(now)}${before === null ? '' : ` (${text(before)})`}`;
  };
  const recovery = joined([
    maybe2(
      field('hrv', (v) => `${Math.round(v)} ms`),
      'HRV',
    ),
    maybe2(field('sleepSeconds', formatHours), 'sleep'),
    maybe2(
      field('restingHr', (v) => String(Math.round(v))),
      'resting HR',
    ),
  ]);
  const scores = present(weekOf(monday).map((day) => data.nightOn.get(day))).map(
    (night) => nightStats(night).score,
  );
  const score = average(scores);
  return joined(
    [
      `Week ${weekRange(monday)} ${monday.slice(0, 4)}.`,
      `Done ${summary.done} of ${summary.planned} planned workouts (last week ${last.done}/${last.planned}).`,
      `In total: ${summary.minutes} min with the watch, swim ${Math.round(summary.swimMeters)} m, run ${(summary.runMeters / 1000).toFixed(1)} km.`,
      targetsLine(data, monday, today),
      'Days:',
      ...days.map((day) => `- ${dayLine(data, day)}`),
      recovery && `Recovery this week (the 4 weeks before in brackets): ${recovery}.`,
      score !== null && `Sleep score ${Math.round(score)} on average.`,
      weightLine(data, today),
      data.deloadWeeks.has(monday) && 'This was a lighter week (about 70% bells).',
      `Next week's plan: ${planOfWeek(data, next)
        .map((day) => `${dayShort(addDays(next, day.weekday - 1))} ${day.title} ${day.time}`)
        .join('; ')}.`,
    ],
    '\n',
  );
}

const maybe2 = (value: string | null, name: string) => (value === null ? null : `${name} ${value}`);

/** Everything in one message, for a chat instead of the API. */
export const chatMessage = (kind: CoachKind, prompt: string): string =>
  `Please act as my coach. ${coachInstructions[kind]}\n\nMy data:\n${prompt}`;

export type CoachSection = { title: string | null; lines: string[] };

/** A pasted or received answer without markdown, or null when nothing is left. */
export function cleanAnswer(answer: string): string | null {
  const text = answer
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) =>
      line
        .trim()
        .replace(/^#{1,6}\s*/, '')
        .replace(/\*\*|__/g, '')
        .replace(/^[-*•]\s*/, '• '),
    )
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text === '' ? null : text;
}

/** "Went well:" and the lines under it. */
export function coachSections(text: string): CoachSection[] {
  const sections: CoachSection[] = [];
  for (const line of text.split('\n').filter((entry) => entry !== '')) {
    const title = /^([A-Z][\w ]{2,24}):\s*(.*)$/.exec(line);
    if (title?.[1]) {
      sections.push({ title: title[1], lines: title[2] ? [title[2]] : [] });
      continue;
    }
    const open = sections.at(-1);
    const entry = line.replace(/^• /, '');
    if (open) open.lines.push(entry);
    else sections.push({ title: null, lines: [entry] });
  }
  return sections;
}
