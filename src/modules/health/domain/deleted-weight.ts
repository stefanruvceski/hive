// Weights the user deleted. The service that sent one still has it and sends it again with every sync,
// so Health remembers the day and the value. Pure; tested in deleted-weight.test.ts.

/** Two services write the same weigh-in with a few grams between them. */
const SAME_KG = 0.15;

/** `2026-12-20:82.4`, the key of a `weight-deleted` mark. */
export const deletedWeightKey = (date: string, kg: number | '%'): string => `${date}:${kg}`;

/** Whether this is the weigh-in the user deleted. Another weight of that day is a new weigh-in. */
export function isDeletedWeight(
  { date, kg }: { date: string; kg: number },
  deleted: readonly string[],
): boolean {
  return deleted.some((key) => {
    const [day, value] = key.split(':');
    return day === date && Math.abs(Number(value) - kg) < SAME_KG;
  });
}
