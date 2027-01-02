import { type Grey } from './ghost';
import { ART, coverJacket, madeJacket } from './jacket';
import { SCREEN } from './wallpaper';

const seobe = { title: 'Seobe', author: 'Miloš Crnjanski' };
const tones = (grey: Uint8Array) => [...new Set(grey)].sort((a, b) => a - b);
/** How much of some rows is black. */
const blackIn = ({ grey }: { grey: Uint8Array }, from: number, to: number) => {
  const rows = grey.subarray(from * SCREEN.width, to * SCREEN.width);
  return rows.filter((tone) => tone === 0).length / rows.length;
};
/** Light at the top and dark at the bottom. */
const art: Grey = {
  ...ART,
  grey: Uint8Array.from({ length: ART.width * ART.height }, (_, i) => 220 - (i / (ART.width * ART.height)) * 190), // prettier-ignore
};

it('puts the cover above a black band with the title, all in black and white', () => {
  const jacket = coverJacket(seobe, art);
  expect(jacket).toMatchObject(SCREEN);
  expect(tones(jacket.grey)).toEqual([0, 255]);
  expect(blackIn(jacket, 0, 60)).toBeLessThan(0.2);
  expect(blackIn(jacket, ART.height - 60, ART.height)).toBeGreaterThan(0.8);
  // The letters are white on the band, and nothing touches its edges.
  expect(blackIn(jacket, ART.height, SCREEN.height)).toBeGreaterThan(0.6);
  expect(blackIn(jacket, ART.height, SCREEN.height)).toBeLessThan(0.97);
  expect(blackIn(jacket, SCREEN.height - 6, SCREEN.height)).toBe(1);
});

it('draws a cover of its own for every title, and others when asked', () => {
  const jacket = madeJacket(seobe);
  expect(tones(jacket.grey)).toEqual([0, 255]);
  expect(madeJacket(seobe)).toEqual(jacket);
  const drawings = [madeJacket({ ...seobe, title: 'Dnevnik o Čarnojeviću' }), madeJacket(seobe, 1)];
  for (const other of drawings) expect(other.grey).not.toEqual(jacket.grey);
  // A drawing is neither empty nor all black, whichever it is.
  for (let turn = 0; turn < 24; turn += 1) {
    const black = blackIn(madeJacket(seobe, turn), 0, 440);
    expect(black).toBeGreaterThan(0.1);
    expect(black).toBeLessThan(0.9);
  }
}, 20_000);

it.each([
  ['a long title', { title: 'Kako sam postao glup, i još dvanaest kratkih priča o sreći i nesreći', author: 'X' }], // prettier-ignore
  ['one endless word', { title: 'Prestolonaslednikovičevićima', author: '' }],
  ['Cyrillic', { title: 'Тврђава', author: 'Меша Селимовић' }],
  ['a title without a letter that can be drawn', { title: '💪', author: '' }],
])('keeps %s on the page', (_, about) => {
  /** How many points at both sides of some rows are not what they should be. */
  const beside = ({ grey }: { grey: Uint8Array }, from: number, paper: number) =>
    grey.filter((tone, i) => {
      const x = i % SCREEN.width;
      return i >= from * SCREEN.width && (x < 8 || x >= SCREEN.width - 8) && tone !== paper;
    }).length;
  expect(beside(madeJacket(about), 460, 255)).toBe(0);
  expect(beside(coverJacket(about, art), ART.height, 0)).toBe(0);
});
