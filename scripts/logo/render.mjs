// Draws every picture of Hive's logo from assets/logo.json, the same file the app draws it from.
//   pnpm logo:render
// Needs Playwright's Chromium on the machine; nothing in the app or in CI depends on it.
// The app icon, the splash and the notification icon are native: a new logo needs a new build.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const { size, back, cells } = JSON.parse(readFileSync(join(root, 'assets/logo.json'), 'utf8'));
const { chromium } = createRequire(import.meta.url)('playwright');

const stops = (from, to) =>
  `<stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
const corner = '<linearGradient x1="0" y1="0" x2="1" y2="1"';

const comb = `<defs>${cells
  .map(({ from, to }, index) => `${corner} id="cell-${index}">${stops(from, to)}`)
  .join('')}</defs>${cells
  .map(({ d }, index) => `<path d="${d}" fill="url(#cell-${index})"/>`)
  .join('')}`;
const whiteComb = cells.map(({ d }) => `<path d="${d}" fill="#fff"/>`).join('');

/** Navy with a honey glow behind the comb; `inset` and `radius` make it a tile. */
const ground = (inset = 0, radius = 0) => {
  const side = size - 2 * inset;
  const rect = `<rect x="${inset}" y="${inset}" width="${side}" height="${side}" rx="${radius}"`;
  const glow = `stop-color="${back.glow}" stop-opacity`;
  return `<defs>${corner} id="back">${stops(back.from, back.to)}<radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="${size / 2}" cy="${size / 2}" r="${back.glowRadius}"><stop ${glow}="${back.glowOpacity}"/><stop offset="1" ${glow}="0"/></radialGradient></defs>${rect} fill="url(#back)"/>${rect} fill="url(#glow)"/>`;
};

/** The part of the drawing an app icon shows: Android cuts 18 of 108 off every side. */
const ICON = 18;
const TILE_RADIUS = 0.225 * (size - 2 * ICON); // Layout.logo.corner
const svg = (body, inset = 0) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${inset} ${inset} ${size - 2 * inset} ${size - 2 * inset}">${body}</svg>\n`;
const tile = svg(ground(ICON, TILE_RADIUS) + comb, ICON);

/** File, its side in pixels, the drawing. */
const pictures = [
  ['icon.png', 1024, svg(ground() + comb, ICON)],
  ['android-icon-foreground.png', 1024, svg(comb)],
  ['android-icon-background.png', 512, svg(ground())],
  ['android-icon-monochrome.png', 1024, svg(whiteComb)],
  // Android draws it 24 dp and uses only its shape.
  ['notification-icon.png', 96, svg(whiteComb, 21)],
  // The pale cells are lost on the light background, so there the comb stays on its tile.
  ['splash-icon.png', 512, tile],
  ['splash-icon-dark.png', 512, svg(comb, ICON)],
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, side, drawing] of pictures) {
  await page.setViewportSize({ width: side, height: side });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${drawing}`);
  await page.screenshot({
    path: join(root, 'assets/images', name),
    // The store refuses an app icon with transparency.
    omitBackground: name !== 'icon.png',
  });
}
await browser.close();
writeFileSync(join(root, 'docs/design/logo.svg'), tile);
