// Geometry of Health's charts. Pure; the components draw it.

export type ChartPoint = { x: number; y: number };
export type Scale = { low: number; high: number };

/** The values' range with a little air, never flat; `zero` starts it at nothing (bars). */
export function scaleOf(values: readonly number[], zero = false): Scale {
  if (values.length === 0) return { low: 0, high: 1 };
  const high = Math.max(...values);
  const low = zero ? 0 : Math.min(...values);
  if (high === low) return zero ? { low: 0, high: high || 1 } : { low: low - 1, high: high + 1 };
  const air = (high - low) * 0.12;
  return { low: zero ? 0 : low - air, high: high + air };
}

/** Where a value is drawn; `flip` puts smaller ones higher (a pace gets better downwards). */
export function heightOf(value: number, { low, high }: Scale, height: number, flip = false) {
  const share = (value - low) / (high - low);
  return (flip ? share : 1 - share) * height;
}

const at = (point: ChartPoint) => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`;

/** A smooth line through the points that never swings past them (monotone cubic). */
export function linePath(points: readonly ChartPoint[]): string {
  const [first] = points;
  if (!first) return '';
  const slopes = points.slice(1).map((point, index) => {
    const before = points[index] ?? point;
    return point.x === before.x ? 0 : (point.y - before.y) / (point.x - before.x);
  });
  const tangents = points.map((_, index) => {
    const before = slopes[index - 1];
    const after = slopes[index];
    if (before === undefined || after === undefined) return before ?? after ?? 0;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  let path = `M${at(first)}`;
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1] ?? first;
    const to = points[index] ?? first;
    const third = (to.x - from.x) / 3;
    path += `C${at({ x: from.x + third, y: from.y + third * (tangents[index - 1] ?? 0) })} ${at({
      x: to.x - third,
      y: to.y - third * (tangents[index] ?? 0),
    })} ${at(to)}`;
  }
  return path;
}

/** A bar standing on the baseline, rounded at its data end only. */
export function barPath(
  x: number,
  y: number,
  width: number,
  bottom: number,
  round: number,
): string {
  const height = bottom - y;
  if (height <= 0) return '';
  const r = Math.min(round, width / 2, height);
  return `M${x} ${bottom}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + width - r}Q${x + width} ${y} ${x + width} ${y + r}V${bottom}Z`;
}
