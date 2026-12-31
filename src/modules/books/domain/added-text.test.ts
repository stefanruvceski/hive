import { addedText } from './added-text';

const seobe = { id: 'a', title: 'Seobe' };
const bad = { name: 'x.pdf', problem: 'unknown' } as const;

it.each([
  [{ added: [seobe], already: [], refused: [] }, 'Seobe is on your shelf.'],
  [
    { added: [seobe, seobe], already: ['b'], refused: [] },
    '2 files are on your shelf. 1 was there already.',
  ],
  [{ added: [], already: ['a'], refused: [] }, 'It was on your shelf already.'],
  [{ added: [], already: [], refused: [bad] }, 'Hive doesn’t know this kind of file.'],
  [
    { added: [seobe], already: [], refused: [bad] },
    'Seobe is on your shelf. x.pdf: Hive doesn’t know this kind of file.',
  ],
  [{ added: [], already: [], refused: [bad, bad] }, '2 could not be added.'],
])('%j reads %p', (result, text) => {
  expect(addedText(result)).toBe(text);
});
