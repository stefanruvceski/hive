import { comicPages } from './comic';

it('sorts pages by number and leaves the rest out', () => {
  const entries = [
    'v/10.jpg',
    'v/9.jpg',
    'v/1.PNG',
    'info.xml',
    '__MACOSX/v/1.jpg',
    'v/.2.jpg',
  ].map((name) => ({ name, method: 0, packed: 1, size: 1, offset: 0 }));
  expect(comicPages(entries).map(({ name }) => name)).toEqual(['v/1.PNG', 'v/9.jpg', 'v/10.jpg']);
});
