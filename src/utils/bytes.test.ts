import { formatBytes } from './bytes';

it.each([
  [0, '0 bytes'],
  [812, '812 bytes'],
  [81_200, '81 KB'],
  [3_440_000, '3,4 MB'],
  [12_000_000, '12 MB'],
  [2_500_000_000, '2,5 GB'],
  [-5, '0 bytes'],
])('%s bytes read as %s', (bytes, text) => {
  expect(formatBytes(bytes)).toBe(text);
});
