import { act, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState } from 'react-native';

import { receiveSharedBooks } from './data/shared-files';
import { BooksStartupSync } from './startup-sync';

jest.mock('./data/shared-files');
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

it('opens books shared to an open Hive when it comes to the front', async () => {
  const add = jest.spyOn(AppState, 'addEventListener').mockClear();
  await render(<BooksStartupSync />);
  const turn = (state: 'active' | 'background') =>
    act(async () => {
      for (const [, listener] of add.mock.calls) listener(state);
    });
  jest.mocked(receiveSharedBooks).mockReturnValue('s1');
  await turn('background');
  expect(router.push).not.toHaveBeenCalled();
  await turn('active');
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/books/shared/[share]',
    params: { share: 's1' },
  });
  await screen.unmount();
});
