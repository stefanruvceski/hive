// Draws the pictures of Hive's logo from assets/logo.json, the same file the app draws it from. The
// icons of the other logos are not pictures: plugins/with-android-app-icons.js writes them.
//   pnpm logo:render
// Needs Playwright's Chromium on the machine; nothing in the app or in CI depends on it.
// The app icon, the splash and the notification icon are native: a new logo needs a new build.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const { size, back, logos } = JSON.parse(readFileSync(join(root, 'assets/logo.json'), 'utf8'));
const load = createRequire(import.meta.url);
const { chromium } = load('playwright');
const { oneColor } = load('../../plugins/with-android-app-icons.js');
/** The logo of the app's own icon, the splash and the notifications (`defaultLogo`). */
const USUAL = 'comb';

const stops = (from, to) =>
  `<stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
const corner = '<linearGradient x1="0" y1="0" x2="1" y2="1"';

/** A logo without its background. */
const mark = (id) =>
  logos[id]
    .map(({ colors, line: [x1, y1, x2, y2], d, gap }, index) => {
      const steps = colors.map(
        (color, step) => `<stop offset="${step / (colors.length - 1)}" stop-color="${color}"/>`,
      );
      return `<linearGradient id="${id}-${index}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${steps.join('')}</linearGradient>${gap ? `<path d="${gap}" fill="${back.gap}"/>` : ''}<path d="${d}" fill="url(#${id}-${index})"/>`;
    })
    .join('');
const white = ({ paths, clip }) =>
  `<clipPath id="clip"><path d="${clip}"/></clipPath><g clip-path="url(#clip)">${paths.map((d) => `<path d="${d}" fill="#fff"/>`).join('')}</g>`;
const comb = mark(USUAL);
const whiteComb = white(oneColor(size, logos[USUAL]));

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
/** All of them in a row, for the documentation. */
const side = size - 2 * ICON;
const step = side + 12;
const names = Object.keys(logos);
const row = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ICON} ${ICON} ${names.length * step - 12} ${side}">${names
  .map(
    (id, index) =>
      `<g transform="translate(${index * step})">${ground(ICON, TILE_RADIUS)}${mark(id)}</g>`,
  )
  .join('')}</svg>\n`;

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
writeFileSync(join(root, 'docs/design/logos.svg'), row);
