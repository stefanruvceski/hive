import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing';

import { routeOfLink } from './shared-route';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-sharing', () => ({ clearSharedPayloads: jest.fn(), getSharedPayloads: jest.fn() }));

const sharing = (...payloads: [string, string][]) =>
  jest
    .mocked(getSharedPayloads)
    .mockReturnValue(payloads.map(([shareType, value]) => ({ shareType, value })) as never);
const link = (path = 'hive://expo-sharing') => routeOfLink({ path, initial: false });

beforeEach(() => jest.clearAllMocks());

it('sends books to Books and pictures to Prints', () => {
  sharing(['file', 'content://downloads/1']);
  expect(link()).toMatch(/^\/books\/shared\/[\w-]+$/);
  sharing(['image', 'content://media/1']);
  expect(link()).toMatch(/^\/prints\/shared\/[\w-]+$/);
  expect(clearSharedPayloads).toHaveBeenCalledTimes(2);
});

it('leaves every other link alone, and never throws', () => {
  sharing();
  expect(link('/habits')).toBe('/habits');
  jest.mocked(getSharedPayloads).mockImplementation(() => {
    throw new Error('no module');
  });
  expect(link('/habits')).toBe('/habits');
});
