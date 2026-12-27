import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PrintsPrinter } from './index';
import { useNearbyPrinters, useSavePrinter } from '../../data/queries';
import { NotSelphyError } from '../../domain/errors';
import { loaded, metrics, mutation } from '../test-data';

jest.mock('../../data/queries');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));

const save = jest.fn();
const found = { name: 'Canon SELPHY CP1500', host: '192.168.1.20', port: 631 };
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useNearbyPrinters).mockReturnValue(loaded([found]));
  jest.mocked(useSavePrinter).mockReturnValue(mutation(save));
});

const renderScreen = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PrintsPrinter />
    </SafeAreaProvider>,
  );

describe('PrintsPrinter', () => {
  it('saves the printer that was found, once, and goes back', async () => {
    await renderScreen();
    const user = userEvent.setup();

    await user.press(screen.getByTestId('prints-printer-192.168.1.20'));
    await user.press(screen.getByTestId('prints-printer-192.168.1.20'));
    expect(save).toHaveBeenCalledTimes(1);
    save.mock.calls[0]?.[1].onSuccess();
    expect(router.back).toHaveBeenCalled();
  });

  it('takes a typed address, and says when something else is there', async () => {
    jest.mocked(useNearbyPrinters).mockReturnValue(loaded([]));
    await renderScreen();
    const user = userEvent.setup();
    expect(screen.getByTestId('prints-printer-search')).toHaveTextContent(/No SELPHY found/);

    await user.type(screen.getByTestId('prints-printer-address'), 'my printer');
    await user.press(screen.getByTestId('prints-printer-use'));
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByTestId('prints-printer-error')).toHaveTextContent(/like 192/);

    await user.clear(screen.getByTestId('prints-printer-address'));
    await user.type(screen.getByTestId('prints-printer-address'), '192.168.1.9');
    await user.press(screen.getByTestId('prints-printer-use'));
    expect(save).toHaveBeenCalledWith({ host: '192.168.1.9', port: 631 }, expect.anything());

    save.mock.calls[0]?.[1].onError(new NotSelphyError());
    await waitFor(() =>
      expect(screen.getByTestId('prints-printer-error')).toHaveTextContent(/not a SELPHY/),
    );
  });
});
