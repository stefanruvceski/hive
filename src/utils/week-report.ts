// Your week: what each app says about a week, and what goes together across apps. Pure; the apps
// read their part in `data/week-report.ts`, the registry lists them. Tested in week-report.test.ts.
import { isoToDate } from './iso-date';

export type WeekLine = {
  id: string;
  label: string;
  value: string;
  /** The same a week earlier, when there was something. */
  before?: string;
};

/** A way to sort days in two: with a workout, after a short night. */
export type DaySplit = {
  id: string;
  /** "On days with a workout" */
  when: string;
  days: ReadonlySet<string>;
  /** Every day the app can tell about, `days` among them. */
  known: ReadonlySet<string>;
};

/** One number a day: habits done, money spent. */
export type DayMeasure = {
  id: string;
  /** "of habits done"; follows the number. */
  what: string;
  format: (value: number) => string;
  values: ReadonlyMap<string, number>;
};

export type WeekReport = {
  lines: WeekLine[];
  splits: readonly DaySplit[];
  measures: readonly DayMeasure[];
};

/** `monday` starts the week that is shown; the days up to `today` tell what goes together. */
export type WeekReporter = (monday: string, today: string) => WeekReport;

/** What goes together is looked for in this many days, today (not over yet) left out. */
export const PATTERN_DAYS = 56;

export function addDays(day: string, count: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export const mondayOf = (day: string): string => addDays(day, -((isoToDate(day).getDay() + 6) % 7));

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

/** "21–27 Dec", "28 Dec – 3 Jan" */
export function weekName(monday: string): string {
  const [from, to] = [isoToDate(monday), isoToDate(addDays(monday, 6))];
  const end = `${to.getDate()} ${MONTHS[to.getMonth()]}`;
  return from.getMonth() === to.getMonth()
    ? `${from.getDate()}–${end}`
    : `${from.getDate()} ${MONTHS[from.getMonth()]} – ${end}`;
}

/** The days from `from` to `to`, both included. */
export function daysFrom(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

/** The days patterns are looked for in; none from before `start`, when the app was not in use. */
export const patternDays = (today: string, start: string): string[] => {
  const from = addDays(today, -PATTERN_DAYS);
  return daysFrom(start > from ? start : from, addDays(today, -1));
};

/** This week's lines with last week's values beside them. */
export function withBefore(now: readonly WeekLine[], before: readonly WeekLine[]): WeekLine[] {
  const old = new Map(before.map((line) => [line.id, line.value]));
  return now.map((line) => {
    const value = old.get(line.id);
    return value === undefined ? line : { ...line, before: value };
  });
}

export type Pattern = { id: string; text: string };

/** Fewer days than this on either side say nothing. */
const MIN_DAYS = 8;
/** How far apart the two averages must be, in standard errors: chance alone rarely gets there. */
const MIN_DISTANCE = 2.8;
const MOST_PATTERNS = 4;

function spread(values: readonly number[]) {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const squares = values.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  return { mean, error: squares / (values.length - 1) / values.length };
}

/**
 * What goes together between two apps, the clearest first: "On days with a workout 82 % of habits
 * done, on other days 54 %". Nothing is said about a difference that chance explains as well.
 */
export function findPatterns(
  reports: readonly { app: string; report: Pick<WeekReport, 'splits' | 'measures'> }[],
): Pattern[] {
  const found: (Pattern & { distance: number })[] = [];
  for (const { app, report } of reports) {
    for (const split of report.splits) {
      for (const other of reports) {
        if (other.app === app) continue;
        for (const measure of other.report.measures) {
          const yes: number[] = [];
          const no: number[] = [];
          for (const [day, value] of measure.values) {
            if (split.days.has(day)) yes.push(value);
            else if (split.known.has(day)) no.push(value);
          }
          if (yes.length < MIN_DAYS || no.length < MIN_DAYS) continue;
          const [a, b] = [spread(yes), spread(no)];
          const error = Math.sqrt(a.error + b.error);
          const gap = Math.abs(a.mean - b.mean);
          if (gap === 0 || measure.format(a.mean) === measure.format(b.mean)) continue;
          const distance = error === 0 ? Number.MAX_VALUE : gap / error;
          if (distance < MIN_DISTANCE) continue;
          found.push({
            id: `${split.id}-${measure.id}`,
            text: `${split.when}: ${measure.format(a.mean)} ${measure.what}. Otherwise ${measure.format(b.mean)}.`,
            distance,
          });
        }
      }
    }
  }
  return found
    .sort((a, b) => b.distance - a.distance)
    .slice(0, MOST_PATTERNS)
    .map(({ id, text }) => ({ id, text }));
}

export type WeekMessage = {
  /** "21–27 Dec" */
  week: string;
  /** The week still runs. */
  open: boolean;
  parts: readonly { title: string; lines: readonly WeekLine[] }[];
  patterns: readonly Pattern[];
  /** What the user added, in any language. */
  note: string;
};

/** The week as a message for the Claude app. */
export function weekMessage({ week, open, parts, patterns, note }: WeekMessage): string {
  const said = note.trim();
  return [
    'You are a direct, warm friend who is good with numbers. This is my week from Hive, the app I keep my life in. Look at it as one picture, not app by app.',
    '',
    'Answer in three short parts: what went well, what held me back (connect the areas if the numbers do), and one small thing to try next week. Use the actual numbers. Under 180 words, no medical or investment advice.',
    said ? 'Write in the language of my note.' : 'Write in the language I usually use with you.',
    '',
    `WEEK ${week}${open ? ' (not over yet)' : ''}`,
    ...parts.flatMap(({ title, lines }) => [
      '',
      title.toUpperCase(),
      ...lines.map(
        ({ label, value, before }) =>
          `${label}: ${value}${before === undefined ? '' : ` (week before: ${before})`}`,
      ),
    ]),
    ...(patterns.length > 0
      ? ['', 'WHAT WENT TOGETHER IN THE LAST 8 WEEKS', ...patterns.map(({ text }) => `- ${text}`)]
      : []),
    ...(said ? ['', 'MY NOTE', said] : []),
  ].join('\n');
}
