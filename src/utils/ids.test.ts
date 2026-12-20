import { newId } from './ids';

describe('newId', () => {
  it('makes distinct ids even within the same millisecond', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newId()));
    expect(ids.size).toBe(1000);
  });
});
