import { pageFor, paperOfMedia, turned } from './papers';

describe('pageFor', () => {
  it('sends the whole postcard at 300 dpi, and knows what is lost at its edges', () => {
    expect(pageFor('postcard', 'borderless')).toEqual({
      width: 1181,
      height: 1748,
      lost: { x: 41, y: 55 },
    });
  });

  it('sends only what fits inside the white border', () => {
    expect(pageFor('postcard', 'border')).toEqual({
      width: 1122,
      height: 1661,
      lost: { x: 0, y: 0 },
    });
  });

  it('knows the other papers, and that an L loses more than a postcard', () => {
    expect(pageFor('l', 'borderless')).toEqual({
      width: 1051,
      height: 1406,
      lost: { x: 47, y: 60 },
    });
    expect(pageFor('card', 'borderless')).toMatchObject({ width: 638, height: 1016 });
  });

  it('turns for a wide photo', () => {
    expect(turned(pageFor('postcard', 'borderless'))).toEqual({
      width: 1748,
      height: 1181,
      lost: { x: 55, y: 41 },
    });
  });
});

describe('paperOfMedia', () => {
  it.each([
    ['jpn_hagaki_100x148mm', 'postcard'],
    ['om_dsc-photo_89x119mm', 'l'],
    ['om_card_54x86mm', 'card'],
    ['iso_a4_210x297mm', null],
    [undefined, null],
  ])('%s is %s', (media, paper) => {
    expect(paperOfMedia(media)).toBe(paper);
  });
});
