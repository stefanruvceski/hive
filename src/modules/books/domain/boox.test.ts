import {
  dataOf,
  readBatch,
  readBooks,
  readBookUrl,
  readBucket,
  readCategories,
  readDevices,
  readPictures,
  readPushId,
  readRows,
  readStorageKeys,
  readTaken,
  readToken,
  readUid,
} from './boox';

const answer = (data: unknown, result = 0) => JSON.stringify({ result_code: result, data });

it.each([
  [401, answer(null), 'sign-in'],
  // A firewall on the way: no reason to end the sign-in.
  [403, '<html>', 'changed'],
  [200, answer(null, 102001), 'code'],
  [200, answer(null, 140001), 'changed'],
  [200, '<html>', 'changed'],
  [502, '<html>', 'offline'],
  [500, '{}', 'offline'],
  [404, '{}', 'changed'],
])('%d %s means %s', (status, body, problem) => {
  expect(() => dataOf(status, body)).toThrow(`BOOX: ${problem}`);
});

it('unwraps an answer, also one without a wrapping', () => {
  expect(dataOf(200, answer({ a: 1 }))).toEqual({ a: 1 });
  expect(dataOf(200, '{"url":"x"}')).toEqual({ url: 'x' });
});

it('reads the account, the storage and a send', () => {
  expect(readToken({ token: 't' })).toBe('t');
  expect(readUid({ uid: 42 })).toBe('42');
  expect(() => readUid({ uid: '../other' })).toThrow('changed');
  expect(
    readBucket({ 'onyx-cloud': { bucket: 'b', aliEndpoint: 'https://oss-x.aliyuncs.com' } }),
  ).toEqual({
    name: 'b',
    host: 'oss-x.aliyuncs.com',
  });
  expect(readStorageKeys({ AccessKeyId: 'i', AccessKeySecret: 's', SecurityToken: 't' })).toEqual({
    id: 'i',
    secret: 's',
    token: 't',
  });
  expect(() => readStorageKeys({ AccessKeyId: 'i' })).toThrow('changed');
  expect(readPushId({ _id: 'p' })).toBe('p');
  expect([readTaken({ downloaded: true }), readTaken({}), readTaken(null)]).toEqual([
    true,
    false,
    false,
  ]);
  expect(readDevices([{ id: 'd', name: 'Mine' }, { model: 'Picco' }, {}])).toEqual([
    { id: 'd', name: 'Mine' },
    { id: '1', name: 'Picco' },
  ]);
});

it('reads to-dos and countdowns, and never takes a missing list for an empty one', () => {
  const at = '2026-12-01T10:00:00.000Z';
  const todos = [
    { _id: 's1', customId: 'h1', content: 'Milk', finished: true, createdAt: at },
    { _id: 's2', content: '' },
  ];
  expect(readRows({ list: todos }, 'todos')).toEqual([
    {
      serverId: 's1',
      customId: 'h1',
      createdAt: at,
      line: { title: 'Milk', done: true, date: null },
    },
    // Without a text Hive can read it is still there.
    { serverId: 's2', customId: null, createdAt: null, line: null },
  ]);
  // Midnight in Belgrade, where the test runs.
  const days = [
    { _id: 's3', title: 'Sea', date: '2027-06-30T22:00:00.000Z' },
    { _id: 's4', title: 'Some day', date: 'soon' },
  ];
  expect(readRows({ list: days }, 'countdowns').map(({ line }) => line)).toEqual([
    { title: 'Sea', done: false, date: '2027-07-01' },
    null,
  ]);
  expect(() => readRows({}, 'todos')).toThrow('changed');
  expect(() => readRows(null, 'todos')).toThrow('changed');
  expect(() => readRows({ list: [{ content: 'no id' }] }, 'todos')).toThrow('changed');
  expect([
    ...readBatch({
      list: [
        { ok: true, id: 's1', customId: 'h1' },
        { ok: true, id: 's2' },
        { ok: false, id: 's3' },
      ],
    }),
  ]).toEqual([
    ['h1', 's1'],
    ['s2', 's2'],
  ]);
});

it('reads the bookstore as the real one answers, without its empty shelves', () => {
  const categories = [
    {
      id: 2,
      name: 'Fiction',
      subCategory: [
        {
          id: 4,
          name: 'Literature',
          bookCount: 17375,
          subCategory: [
            { id: 5, name: 'Adventure', bookCount: 2450 },
            { id: 49, name: 'Politics', bookCount: 0 },
          ],
        },
      ],
    },
  ];
  expect(readCategories({ data: categories })).toEqual([
    {
      id: 2,
      name: 'Fiction',
      books: null,
      children: [
        {
          id: 4,
          name: 'Literature',
          books: 17375,
          children: [{ id: 5, name: 'Adventure', books: 2450, children: [] }],
        },
      ],
    },
  ]);
  expect(
    readBooks({
      total: 2450,
      items: [
        {
          id: 30638,
          name: 'Moby Dick',
          author: 'Melville, Herman',
          image_url: 'https://static-us.boox.com/c.jpg',
          file_size: 1060497,
        },
        { id: 1, name: 'Elsewhere', image_url: 'https://evil.example.com/c.jpg' },
        { name: 'no id' },
      ],
    }),
  ).toEqual({
    total: 2450,
    items: [
      {
        id: '30638',
        title: 'Moby Dick',
        author: 'Melville, Herman',
        cover: 'https://static-us.boox.com/c.jpg',
        size: 1060497,
      },
      { id: '1', title: 'Elsewhere', author: '', cover: null, size: null },
    ],
  });
  expect(readBookUrl({ url: 'https://static-us.boox.com/book/a.epub' })).toBe(
    'https://static-us.boox.com/book/a.epub',
  );
  expect(() => readBookUrl({ url: 'https://evil.example.com/a.epub' })).toThrow('changed');
  expect(() => readBooks({})).toThrow('changed');
});

it('reads the wallpapers with a small copy for the list', () => {
  const url = 'https://static-us.boox.com/nano/screenSavers/a.png';
  expect(
    readPictures({ count: 378, items: [{ id: 'w', url, title: 'Calm' }, { id: 'x' }] }),
  ).toEqual({
    total: 378,
    items: [{ id: 'w', title: 'Calm', url, preview: `${url}?x-oss-process=image/resize,w_240` }],
  });
  expect(() => readPictures([])).toThrow('changed');
});
