import { onShelf, sendText, type ShelfItem, uniqueById } from './shelf';

const item = (id: string, more: Partial<ShelfItem> = {}): ShelfItem => ({
  id,
  kind: 'book',
  title: id,
  author: '',
  format: 'epub',
  state: 'to-read',
  addedAt: `2026-12-0${id.length}T10:00:00.000Z`,
  finishedAt: null,
  ...more,
});
const shelf = [
  item('a', { title: 'Seobe', author: 'Miloš Crnjanski' }),
  item('bb', { title: 'Đavo', state: 'finished' }),
  item('ccc', { kind: 'picture', title: 'Zid' }),
  item('dddd', { title: 'Travnička hronika', author: 'Andrić' }),
  item('ee', { title: 'Now', state: 'reading' }),
];
const ids = (...args: [Parameters<typeof onShelf>[1], string]) =>
  onShelf(shelf, ...args).map(({ id }) => id);

it('shows what is being read first, then the newest', () => {
  expect(ids('all', '')).toEqual(['ee', 'dddd', 'ccc', 'bb', 'a']);
});

it('filters, and searches without the marks on letters', () => {
  expect(ids('to-read', '')).toEqual(['dddd', 'a']);
  expect(ids('pictures', '')).toEqual(['ccc']);
  expect(ids('all', 'ANDRIC travnicka')).toEqual(['dddd']);
  expect(ids('finished', 'djavo')).toEqual(['bb']);
  expect(ids('reading', 'seobe')).toEqual([]);
});

it('says how a send went', () => {
  expect(sendText({ way: 'wifi', result: 'unsure' })).toBe('Check the Picco · over Wi-Fi');
  expect(sendText({ way: 'cloud', result: 'taken' })).toBe('On the Picco · through the cloud');
});

it('lists a book once when two pages hold it', () => {
  const rows = [{ id: 'a' }, { id: 'b' }, { id: 'a' }];
  expect(uniqueById(rows)).toEqual([{ id: 'a' }, { id: 'b' }]);
});
