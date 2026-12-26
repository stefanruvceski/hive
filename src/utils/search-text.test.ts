import { normalizeSearch } from './search-text';

describe('normalizeSearch', () => {
  it.each([
    ['Ћевапи', 'cevapi'],
    ['ćevapi', 'cevapi'],
    ['ĐURĐEVIĆ', 'djurdjevic'],
    ['Ђурђевић', 'djurdjevic'],
    ['Šljive  ', 'sljive'],
    ['Љубав', 'ljubav'],
    [' Plain TEXT 350 ', 'plain text 350'],
    ['Lidl Сок 1Л', 'lidl sok 1l'],
  ])('%s -> %s', (text, expected) => {
    expect(normalizeSearch(text)).toBe(expected);
  });
});
