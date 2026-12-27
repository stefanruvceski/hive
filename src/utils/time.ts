// Times of day as `HH:MM`, the way the apps store and show them. Pure.

export const formatTime = (hour: number, minute: number) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

/** A stored `HH:MM`; null for anything else. */
export function parseTime(
  text: string | null | undefined,
): { hour: number; minute: number } | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text ?? '');
  return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null;
}
