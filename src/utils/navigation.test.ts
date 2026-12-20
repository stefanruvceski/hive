import { router } from 'expo-router';

import { goBack } from './navigation';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));

beforeEach(() => jest.clearAllMocks());

describe('goBack', () => {
  it('goes back when there is a screen to go back to', () => {
    goBack();
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('goes Home when the screen was opened with no history', () => {
    jest.mocked(router.canGoBack).mockReturnValueOnce(false);
    goBack();
    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/');
  });
});
