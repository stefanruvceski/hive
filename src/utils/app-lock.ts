// When a locked app asks again. Pure, table-tested.

/** Away for less than this and nothing asks again: a scan, a share sheet, a look at a message. */
export const lockGraceMs = 30_000;

/**
 * Whether the app is still open to its user after being in the background since `leftAt`. A clock
 * that went backwards (changed by hand) counts as a long time.
 */
export function staysUnlocked(leftAt: number, now: number): boolean {
  const away = now - leftAt;
  return away >= 0 && away < lockGraceMs;
}
