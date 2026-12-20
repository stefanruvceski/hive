import { normalizeSearch } from './search-text';

describe('normalizeSearch', () => {
  it.each([
    ['Ћевапи', 'cevapi'],
    ['ćevapi', 'cevapi'],
    ['ĐURĐEVIĆ', 'djurdjevic'],
    ['Ђурђевић', 'djurdjevic'],
    ['Šljive  ', 'sljive'],
    ['Љубав', 'ljubav'],
  ])('%s -> %s', (text, expected) => {
    expect(normalizeSearch(text)).toBe(expected);
  });
});
