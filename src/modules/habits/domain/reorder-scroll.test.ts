import { scrollBy, scrollLimit } from './reorder';

// E5: on iOS a row held at the bottom edge kept scrolling, into blank space under the list.
describe('scrolling while a row is dragged', () => {
  it('stops at the end of the rows and at the top', () => {
    const limit = scrollLimit({ contentEnd: 1000, viewport: 700, scrolled: 0 });
    expect(limit).toBe(300);
    expect(scrollBy(295, 12, limit)).toBe(300);
    expect(scrollBy(300, 12, limit)).toBe(300);
    expect(scrollBy(5, -12, limit)).toBe(0);
  });

  it('does not scroll a list that fits', () => {
    const limit = scrollLimit({ contentEnd: 400, viewport: 700, scrolled: 0 });
    expect(scrollBy(0, 12, limit)).toBe(0);
  });

  it('does not jump back from the space under the last row', () => {
    const limit = scrollLimit({ contentEnd: 1000, viewport: 700, scrolled: 340 });
    expect(scrollBy(340, 12, limit)).toBe(340);
  });
});
