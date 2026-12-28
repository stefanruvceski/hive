import { act, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { getSharedPayloads } from 'expo-sharing';
import { AppState } from 'react-native';

import { sharedPhotos } from './data/shared-photos';
import { PrintsStartupSync } from './startup-sync';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-sharing', () => ({ clearSharedPayloads: jest.fn(), getSharedPayloads: jest.fn() }));

it('opens photos shared to an open Hive, also without a link that tells of them', async () => {
  const add = jest.spyOn(AppState, 'addEventListener').mockClear();
  jest.mocked(getSharedPayloads).mockReturnValue([]);
  await render(<PrintsStartupSync />);
  const turns = (state: 'active' | 'background') =>
    act(async () => {
      for (const [, listener] of add.mock.calls) listener(state);
    });

  await turns('background');
  await turns('active');
  expect(router.push).not.toHaveBeenCalled();

  jest
    .mocked(getSharedPayloads)
    .mockReturnValueOnce([{ value: 'content://1', shareType: 'image' }]);
  await turns('background');
  expect(router.push).not.toHaveBeenCalled();
  await turns('active');
  expect(router.push).toHaveBeenCalledTimes(1);
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/prints/shared/[share]',
    params: { share: expect.any(String) },
  });
  const route = jest.mocked(router.push).mock.calls[0]?.[0];
  const share = typeof route === 'object' ? String(route.params?.share) : '';
  expect(sharedPhotos(share)).toEqual(['content://1']);

  // Taken once: the next time Hive comes to the front nothing opens.
  await turns('active');
  expect(router.push).toHaveBeenCalledTimes(1);
  await screen.unmount();
});
