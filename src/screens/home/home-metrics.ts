// Home's sizes for a window: the group grid, the cards in it and the Dock. Pure, table-tested.

import { Layout, MaxContentWidth } from '@/constants/theme';

const gap = Layout.gridGapAcross;

export type HomeGrid = {
  /** A card's side: 169, less on a window too narrow for two of them. */
  card: number;
  /** The whole grid; Today and the header line up with it. */
  width: number;
  /** From the window's edge to the grid. */
  inset: number;
  /** Tiles in a card: their scale (1 on most phones), side and the space around them. */
  tile: { scale: number; size: number; gap: number };
};

/**
 * Two square cards on a phone; more where the window (capped at MaxContentWidth) has room. Centered,
 * so on a phone wider than 390 the grid starts past the 20 pt margin. Under 374 the margin goes
 * down to 12 and the cards shrink, tiles included, so nothing is cut on a 320 dp phone.
 */
export function homeGrid(windowWidth: number): HomeGrid {
  const room = Math.min(windowWidth, MaxContentWidth) - 2 * Layout.screenMargin + gap;
  const columns = Math.max(2, Math.floor(room / (Layout.card + gap)));
  const narrow = Math.floor((windowWidth - 2 * Layout.home.narrowMargin - gap) / 2);
  const card = columns === 2 ? Math.min(Layout.card, narrow) : Layout.card;
  const width = columns * card + (columns - 1) * gap;

  const scale = card / Layout.card;
  const size = Math.floor(Layout.icon.card.size * scale);
  // Two tiles and the space between and around them: 13 · 65 · 13 · 65 · 13.
  const tileGap = Math.floor(((card - 2 * size) / 3) * 100) / 100;
  return {
    card,
    width,
    inset: (windowWidth - width) / 2,
    tile: { scale, size, gap: tileGap },
  };
}

/** How much the Dock shrinks so its pinned apps and the Customize button fit beside each other. */
export function dockScale(windowWidth: number, pinned: number): number {
  const { gap: space, padding, customize, sideMargin } = Layout.dock;
  // Pinned apps, the divider (a hairline, counted as 1) and Customize, a gap between each.
  const needed =
    padding.start +
    pinned * Layout.icon.dock.size +
    (pinned > 0 ? 1 : 0) +
    customize +
    (pinned > 0 ? pinned + 1 : 0) * space +
    padding.end;
  return Math.min(1, (windowWidth - 2 * sideMargin) / needed);
}
