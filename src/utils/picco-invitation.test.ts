import { readInvitation } from './picco-invitation';

const WORD = '0123456789abcdef0123456789abcdef';
const KEY = `${'A'.repeat(42)}w=`;

it('reads the code on the Picco', () => {
  expect(readInvitation(`hive-picco 1 https://box.example ${WORD} ${KEY}\n`)).toEqual({
    server: 'https://box.example',
    word: WORD,
    key: KEY,
  });
});

it.each([
  ['another code', 'https://box.example'],
  ['a newer code', `hive-picco 2 https://box.example ${WORD} ${KEY}`],
  ['an open connection', `hive-picco 1 http://box.example ${WORD} ${KEY}`],
  ['a path of its own', `hive-picco 1 https://box.example/x ${WORD} ${KEY}`],
  ['a short word', `hive-picco 1 https://box.example abc ${KEY}`],
  ['a short key', `hive-picco 1 https://box.example ${WORD} AAAA`],
])('refuses %s', (_, text) => {
  expect(readInvitation(text)).toBeNull();
});
