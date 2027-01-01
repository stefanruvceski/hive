import { drawable, inkLetters, layLetters, type Paper } from './letters';

const paper = (width: number, height: number): Paper => ({
  width,
  height,
  grey: new Uint8Array(width * height).fill(255),
});
const blackShare = ({ grey }: Paper) => grey.filter((tone) => tone === 0).length / grey.length;

it('draws capitals, with the letters of Serbian, and leaves out what it has no drawing of', () => {
  expect(drawable('Najjači  čučanj, 32 kg!')).toBe('NAJJAČI ČUČANJ, 32 KG!');
  expect(drawable('Łódź 💪 naïve')).toBe('ÓDŹ NAIVE'.normalize('NFD').replace(/\p{M}/gu, ''));
});

it('draws Cyrillic in Latin letters', () => {
  expect(drawable('Тврђава, Меша Селимовић')).toBe('TVRĐAVA, MEŠA SELIMOVIĆ');
  expect(drawable('Љуљашка и џем')).toBe('LJULJAŠKA I DŽEM');
});

it('lays a line from left to right', () => {
  const one = layLetters('H', 10);
  const three = layLetters('HHH', 10);
  expect(three.width).toBeCloseTo(one.width * 3);
  expect(three.loops).toHaveLength(3);
  // A capital is as high as asked for and stands on the line; the hook of Č is above it.
  const heights = (text: string) =>
    layLetters(text, 10).loops.flatMap((loop) => loop.filter((_, i) => i % 2 === 1));
  expect([Math.min(...heights('H')), Math.max(...heights('H'))]).toEqual([0, 10]);
  expect(Math.max(...heights('Č'))).toBeGreaterThan(12);
});

it('paints them with their holes, in the four greys of the paper', () => {
  const size = 40;
  const o = layLetters('O', size);
  const page = paper(Math.ceil(o.width), size + 2);
  inkLetters(page, o.loops, { x: 0, y: size + 1 });
  const at = (x: number, y: number) => page.grey[y * page.width + x];
  expect(at(page.width >> 1, page.height >> 1)).toBe(255);
  expect(at(6, page.height >> 1)).toBe(0);
  expect(at(0, 0)).toBe(255);
  expect([0, 85, 170, 255]).toEqual(expect.arrayContaining([...new Set(page.grey)]));
  // As much ink as the outlines hold.
  const area = o.loops.reduce(
    (sum, loop) =>
      sum +
      loop.reduce((part, value, i) => {
        if (i % 2 === 1) return part;
        const k = (i + 2) % loop.length;
        return part + (value * (loop[k + 1] ?? 0) - (loop[k] ?? 0) * (loop[i + 1] ?? 0)) / 2;
      }, 0),
    0,
  );
  expect(blackShare(page) * page.grey.length).toBeGreaterThan(area * 0.9);
  expect(blackShare(page) * page.grey.length).toBeLessThan(area * 1.1);
});

it('writes white on black, and cuts off what does not fit', () => {
  const page = paper(20, 20);
  page.grey.fill(0);
  inkLetters(page, layLetters('HHHH', 30).loops, { x: -5, y: 25, tone: 255 });
  expect(page.grey.some((tone) => tone === 255)).toBe(true);
  inkLetters(page, layLetters(' ', 30).loops, { x: 0, y: 10 });
  expect(page.grey).toHaveLength(400);
});
