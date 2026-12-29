// How a print ended, in words and in numbers: what the user says about it, why it failed, and why
// Hive did not know. Pure (docs/decisions/0014).
import { storedProblemText } from './errors';
import { isGoing, statusText } from './job-text';
import type { PrinterProblem } from './selphy';
import type { Doubt, JobStatus } from '../data/schema';

/** What the user can choose from. Stored by value in `problem`: never rename. */
export const failReasons = [
  'paper-jam',
  'no-paper',
  'no-ribbon',
  'nothing',
  'stopped',
  'colors',
  'marks',
  'crop',
  'other',
] as const;
export type FailReason = (typeof failReasons)[number];

/** Short, for a chip and for counting; the printer's own reasons are counted with the user's. */
export const reasonText = {
  'paper-jam': 'Paper jam',
  'no-paper': 'No paper',
  'no-ribbon': 'Ribbon ran out',
  nothing: 'Nothing came out',
  stopped: 'Stopped partway',
  colors: 'Wrong colors',
  marks: 'Lines or spots',
  crop: 'Cut off wrong',
  'no-cassette': 'No paper cassette',
  'cover-open': 'Cover open',
  other: 'Something else',
} satisfies Record<FailReason | PrinterProblem, string>;

const isReason = (problem: string): problem is keyof typeof reasonText =>
  Object.hasOwn(reasonText, problem);

/** The reason as the user can choose it; null when there is none, or only the printer has it. */
export const chosenReason = (problem: string | null): FailReason | null =>
  failReasons.find((reason) => reason === problem) ?? null;

/** What the user says about a print. */
export type Outcome = { printed: true } | { printed: false; reason: FailReason };

type Told = {
  status: JobStatus;
  problem: string | null;
  doubt: Doubt | null;
  settledAt: string | null;
  hiveSaid: JobStatus | null;
};

/** "Printing"; for a print Hive lost track of and is looking for, that it asks. */
export const statusLabel = (job: Pick<Told, 'status' | 'doubt'>): string =>
  isGoing(job) && job.doubt ? 'Asking the printer' : statusText[job.status];

/**
 * Why it failed, or null. What the printer said comes with what to do about it; a print the user
 * judged is over, so there the reason is enough.
 */
export function problemLine({ problem, settledAt }: Pick<Told, 'problem' | 'settledAt'>) {
  if (!problem) return null;
  if (settledAt === null) return storedProblemText(problem);
  return isReason(problem) ? reasonText[problem] : reasonText.other;
}

const doubtText = {
  'no-answer': 'The connection was lost before the printer answered.',
  closed: 'Hive was closed while it sent the photo.',
  'no-number': 'The printer took the photo but gave it no number.',
  forgotten: 'The printer no longer knows this print.',
  'no-end': 'The printer is ready again but never said that this print ended.',
  'gave-up': 'The printer could not be reached for a long time.',
} satisfies Record<Doubt, string>;

/** Why Hive does not know how it ended, or null when it does. Older prints have no reason stored. */
export function doubtLine({ status, doubt }: Pick<Told, 'status' | 'doubt'>): string | null {
  if (status === 'unknown') {
    return doubt ? doubtText[doubt] : 'Hive lost track of this print.';
  }
  return isGoing({ status }) && doubt ? doubtText[doubt] : null;
}

/** "You said so. Hive had “Check the printer”." Null when it is Hive's own reading. */
export function settledLine({ status, settledAt, hiveSaid }: Told): string | null {
  if (settledAt === null) return null;
  if (hiveSaid === null || hiveSaid === status) return 'You said so.';
  return `You said so. Hive had “${statusText[hiveSaid]}”.`;
}

export type Count = { name: string; label: string; count: number };

export type PrintRecord = {
  /** Prints that came out, of those that came out or failed. Canceled ones say nothing. */
  printed: number;
  ended: number;
  /** "Check the printer": the user has not said yet. */
  open: number;
  /** Why prints failed, the most common first. */
  reasons: Count[];
  /** Why Hive did not know how one ended, the most common first. */
  doubts: Count[];
};

const doubtShort = {
  'no-answer': 'No answer after sending',
  closed: 'Hive was closed while sending',
  'no-number': 'No job number',
  forgotten: 'The printer forgot the print',
  'no-end': 'The end was never reported',
  'gave-up': 'Printer out of reach',
} satisfies Record<Doubt, string>;

/** Most common first; equal ones in the order they were met. */
function counted(names: readonly string[], label: (name: string) => string): Count[] {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts]
    .map(([name, count]) => ({ name, label: label(name), count }))
    .sort((a, b) => b.count - a.count);
}

const NOT_RECORDED = 'not-recorded';

/** What went wrong, over all prints that are still in the list or in the archive. */
export function recordOf(jobs: readonly Pick<Told, 'status' | 'problem' | 'doubt'>[]): PrintRecord {
  const having = (status: JobStatus) => jobs.filter((job) => job.status === status);
  const printed = having('completed').length;
  const failed = having('failed');
  const unknown = having('unknown');
  // One still being looked for may yet be found.
  const doubted = jobs.filter((job) => job.status === 'unknown' || (job.doubt && !isGoing(job)));
  return {
    printed,
    ended: printed + failed.length,
    open: unknown.length,
    reasons: counted(
      failed.map(({ problem }) =>
        problem === null ? NOT_RECORDED : isReason(problem) ? problem : 'other',
      ),
      (name) => (isReason(name) ? reasonText[name] : 'No reason given'),
    ),
    doubts: counted(
      doubted.map(({ doubt }) => doubt ?? NOT_RECORDED),
      (name) => (Object.hasOwn(doubtShort, name) ? doubtShort[name as Doubt] : 'Not recorded'),
    ),
  };
}
