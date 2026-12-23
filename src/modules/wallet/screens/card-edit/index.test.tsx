import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { WalletCardEdit } from './index';
import { useCard, useCards, useUpdateCard } from '../../data/queries';
import { card, loaded } from '../test-data';

jest.mock('../../data/queries');
jest.mock('expo-camera', () => ({
  useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
  CameraView: () => null,
}));
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(() => () => undefined),
  router: { push: jest.fn(), back: jest.fn() },
}));

const mutate = jest.fn();
const renderScreen = () =>
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}>
      <WalletCardEdit id="a" />
    </SafeAreaProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useCards).mockReturnValue(loaded([card('a')]));
  jest.mocked(useUpdateCard).mockReturnValue({ mutate, isPending: false } as never);
});

describe('WalletCardEdit', () => {
  it('starts from the saved card, without the camera, and saves the change', async () => {
    jest.mocked(useCard).mockReturnValue(loaded(card('a', { name: 'Maxi', note: 'Mine' })));
    mutate.mockImplementation((_vars: unknown, o: { onSuccess: () => void }) => o.onSuccess());
    await renderScreen();
    const user = userEvent.setup();

    expect(screen.queryByTestId('wallet-scanner')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('wallet-card-duplicate')).not.toBeOnTheScreen();
    await user.clear(screen.getByTestId('wallet-card-name'));
    await user.type(screen.getByTestId('wallet-card-name'), 'Moj Maxi');
    await user.press(screen.getByTestId('wallet-card-save'));

    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'a',
        name: 'Moj Maxi',
        number: '4006381333931',
        format: 'EAN_13',
        note: 'Mine',
      }),
      expect.anything(),
    );
    expect(router.back).toHaveBeenCalled();
  });

  it('shows a missing card instead of a blank screen', async () => {
    jest.mocked(useCard).mockReturnValue(loaded(null));
    await renderScreen();
    expect(screen.getByTestId('wallet-card-edit-missing')).toBeOnTheScreen();
  });
});
