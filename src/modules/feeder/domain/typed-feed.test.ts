import { readTypedFeed } from './typed-feed';

it.each([
  ['feed 2', 2],
  ['Feed', 1],
  ['  feed   the cat 3 ', 3],
  ['feed 2 portions', 2],
  ['feed 0', null],
  ['feed 200', null],
  ['feedback', null],
  ['coffee 2', null],
  ['feed 2.5', null],
  ['', null],
])('reads %p as %p', (typed, portions) => {
  expect(readTypedFeed(typed)).toBe(portions);
});
