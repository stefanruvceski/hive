import { captionLayout } from './caption';
import { pageFor, visibleOf } from './papers';
import { type Caption, captionPlaces } from './sheet';

const page = pageFor('postcard', 'borderless');
const caption = (over: Partial<Caption> = {}): Caption => ({
  text: 'Tara, July 2026',
  size: 0.07,
  ink: 'white',
  place: 'bottom',
  ...over,
});

describe('captionLayout', () => {
  it('stays on the paper in every place, however long and large', () => {
    const { height } = visibleOf(page);
    for (const place of captionPlaces) {
      for (const text of ['Hi', 'word '.repeat(24), 'x'.repeat(120)]) {
        const { lines, size } = captionLayout(caption({ text, place, size: 0.16 }), page);
        expect(lines.length).toBeLessThanOrEqual(4);
        for (const { y } of lines) {
          expect(y - size).toBeGreaterThan(0);
          expect(y).toBeLessThan(height);
        }
      }
    }
  });

  it('breaks between words and loses none', () => {
    const text = 'Our first summer at the sea with everyone';
    const { lines } = captionLayout(caption({ text, size: 0.12 }), page);

    expect(lines.length).toBeGreaterThan(1);
    expect(lines.map((line) => line.text).join(' ')).toBe(text);
  });

  it('is empty for an empty text', () => {
    expect(captionLayout(caption({ text: '  ' }), page).lines).toEqual([]);
  });
});
