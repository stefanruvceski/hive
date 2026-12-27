import { orderText } from './job-text';

describe('orderText', () => {
  it('says how many and with which edge', () => {
    expect(orderText({ paper: 'postcard', copies: 1, finish: 'borderless' })).toBe(
      'Postcard, 100 × 148 mm · 1 copy · Borderless',
    );
    expect(orderText({ paper: 'card', copies: 3, finish: 'border' })).toBe(
      'Card, 54 × 86 mm · 3 copies · White border',
    );
  });
});
