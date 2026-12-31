import { placeAt, rememberPlace } from './catalog-places';

it('finds a place only in its own catalog, and forgets the oldest', () => {
  const place = { catalog: 'c1', url: 'https://example.com/new', title: 'New' };
  const id = rememberPlace(place);
  expect(placeAt(id, 'c1')).toEqual(place);
  expect(placeAt(id, 'c2')).toBeNull();
  expect(placeAt('https://evil.example.com', 'c1')).toBeNull();
  expect(placeAt(undefined, 'c1')).toBeNull();
  for (let more = 0; more < 50; more += 1) rememberPlace(place);
  expect(placeAt(id, 'c1')).toBeNull();
});
