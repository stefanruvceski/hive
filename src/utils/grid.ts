// How a row of equal tiles is spread. Pure, table-tested.

/**
 * As many columns of `tile` as fit in `width` with at least `minGap` between them (at most `max`),
 * and the gap that spreads them from edge to edge. The gap is rounded down to a hundredth: at its
 * exact value the tiles fill the row to the last bit, the layout engine's 32-bit sums come out a
 * hair too wide, and the last tile wraps (three per row instead of four on most phones).
 */
export function tileColumns({
  width,
  tile,
  minGap,
  max,
}: {
  width: number;
  tile: number;
  minGap: number;
  max: number;
}): { columns: number; gap: number } {
  const fits = Math.floor((width + minGap) / (tile + minGap));
  const columns = Math.max(1, Math.min(max, fits));
  if (columns === 1) return { columns, gap: 0 };
  return { columns, gap: Math.floor(((width - columns * tile) / (columns - 1)) * 100) / 100 };
}
