// How long the picture of a print stays on the phone, and which files are over that. Pure.

/** The maintainer's choice (docs/decisions/0013). The print itself stays in the list. */
export const KEEP_DAYS = 30;
const DAY_MS = 24 * 60 * 60_000;

/** When the picture of a print goes, in epoch milliseconds. */
export const keptUntil = (createdAt: string): number => Date.parse(createdAt) + KEEP_DAYS * DAY_MS;

/** Of the prints with a picture, the ones whose picture goes: too old, or deleted from the list. */
export function overdue(
  kept: readonly string[],
  jobs: readonly { id: string; createdAt: string }[],
  now: number,
): string[] {
  const current = new Set(
    jobs.filter(({ createdAt }) => keptUntil(createdAt) > now).map(({ id }) => id),
  );
  return kept.filter((id) => !current.has(id));
}
