import { Layout } from '@/constants/theme';

import { dockScale, homeGrid } from './home-metrics';

describe('homeGrid', () => {
  it.each([320, 360, 375, 390, 412, 600, 673, 1200])('stays inside a %s wide window', (window) => {
    const grid = homeGrid(window);
    expect(grid.inset).toBeGreaterThanOrEqual(12);
    expect(grid.width + 2 * grid.inset).toBeCloseTo(window);
    // The four tiles and the space around them fill the card without spilling over.
    expect(2 * grid.tile.size + 3 * grid.tile.gap).toBeLessThanOrEqual(grid.card);
  });

  it.each([
    [320, 142],
    [360, 162],
    [375, Layout.card],
    [390, Layout.card],
    [1200, Layout.card],
  ])('draws cards on a %s wide window %s wide', (window, card) => {
    expect(homeGrid(window).card).toBe(card);
  });

  it('keeps the design sizes from 375 up', () => {
    expect(homeGrid(390)).toMatchObject({
      width: 350,
      inset: 20,
      tile: { scale: 1, size: Layout.icon.card.size, gap: Layout.cardPadding },
    });
  });
});

describe('dockScale', () => {
  it('leaves the Dock alone where it fits', () => {
    expect(dockScale(390, 4)).toBe(1);
    expect(dockScale(320, 2)).toBe(1);
  });

  it('shrinks four pinned apps to a 320 dp phone, still big enough to tap', () => {
    const scale = dockScale(320, 4);
    expect(scale).toBeLessThan(1);
    expect(Layout.icon.dock.size * scale).toBeGreaterThanOrEqual(Layout.minTouch);
  });
});
