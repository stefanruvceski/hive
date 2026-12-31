import { booksHomeSummary } from './home-summary';

it('names the book being read, else what waits', () => {
  const reading = { title: 'Seobe', author: 'Miloš Crnjanski' };
  expect(booksHomeSummary({ reading, toRead: 3 })).toMatchObject({
    headline: 'Seobe',
    label: 'Reading Seobe by Miloš Crnjanski',
  });
  expect(booksHomeSummary({ reading: { ...reading, author: '' }, toRead: 0 })).toMatchObject({
    label: 'Reading Seobe',
  });
  expect(booksHomeSummary({ reading: null, toRead: 1 })).toMatchObject({
    headline: '1',
    footnote: 'book',
  });
  expect(booksHomeSummary({ reading: null, toRead: 4 })).toMatchObject({ footnote: 'books' });
  expect(booksHomeSummary({ reading: null, toRead: 0 })).toMatchObject({
    headline: 'Nothing to read',
  });
});
