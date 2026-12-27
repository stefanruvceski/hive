import { orderText } from './job-text';

describe('orderText', () => {
  it('says how many and with which edge', () => {
    expect(orderText({ paper: 'postcard', photos: 1, copies: 1, finish: 'borderless' })).toBe(
      'Postcard, 100 × 148 mm · 1 copy · Borderless',
    );
    expect(orderText({ paper: 'card', photos: 4, copies: 3, finish: 'border' })).toBe(
      'Card, 54 × 86 mm · 4 photos · 3 copies · White border',
    );
  });
});
