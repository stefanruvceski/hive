import { fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PrinterConnectionError } from '@/lib/local-printer';

import { PrintsEdit } from './index';
import { forgetPhoto, pickPhoto } from '../../data/photo-files';
import { usePrinters, usePrinterStatus, usePrintPhoto } from '../../data/queries';
import { loaded, metrics, mutation, printer } from '../test-data';

jest.mock('../../data/queries');
jest.mock('../../data/photo-files');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));

const print = jest.fn();
const photo = { uri: 'file:///a.jpg', width: 4000, height: 3000 };
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(pickPhoto).mockResolvedValue(photo);
  jest.mocked(usePrinters).mockReturnValue(loaded([printer]));
  jest
    .mocked(usePrinterStatus)
    .mockReturnValue(loaded({ state: 'ready', problem: null, paper: 'postcard' }));
  jest.mocked(usePrintPhoto).mockReturnValue(mutation(print));
});

const renderScreen = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PrintsEdit />
    </SafeAreaProvider>,
  );

async function withPhoto() {
  await renderScreen();
  const user = userEvent.setup();
  await user.press(screen.getByTestId('prints-edit-choose'));
  await screen.findByTestId('prints-edit-frame');
  return user;
}

describe('PrintsEdit', () => {
  it('prints a wide photo on its side, as set up, once', async () => {
    const user = await withPhoto();

    await user.press(screen.getByTestId('prints-edit-finish-border'));
    await user.press(screen.getByTestId('prints-edit-more'));
    await user.press(screen.getByTestId('prints-edit-more'));
    await user.press(screen.getByTestId('prints-edit-fewer'));
    await user.press(screen.getByTestId('prints-edit-zoom-in'));
    await user.press(screen.getByTestId('prints-edit-print'));
    await user.press(screen.getByTestId('prints-edit-print'));

    expect(print).toHaveBeenCalledTimes(1);
    expect(print).toHaveBeenCalledWith(
      expect.objectContaining({
        printer,
        photo,
        sideways: true,
        paper: 'postcard',
        finish: 'border',
        copies: 2,
        view: { zoom: 1.25, x: 0.5, y: 0.5 },
      }),
      expect.anything(),
    );
    print.mock.calls[0]?.[1].onSuccess();
    expect(router.back).toHaveBeenCalled();
  });

  it('keeps everything as it was when the printer does not answer, so it can be tried again', async () => {
    const user = await withPhoto();
    await user.press(screen.getByTestId('prints-edit-more'));
    await user.press(screen.getByTestId('prints-edit-print'));

    print.mock.calls[0]?.[1].onError(new PrinterConnectionError('unreachable'));
    await waitFor(() =>
      expect(screen.getByTestId('prints-edit-error')).toHaveTextContent(/does not answer/),
    );
    expect(screen.getByTestId('prints-edit-copies')).toHaveTextContent('2');

    await user.press(screen.getByTestId('prints-edit-print'));
    expect(print).toHaveBeenCalledTimes(2);
  });

  it('takes the paper from the printer, and warns when another one is chosen', async () => {
    jest
      .mocked(usePrinterStatus)
      .mockReturnValue(loaded({ state: 'ready', problem: null, paper: 'l' }));
    const user = await withPhoto();

    expect(screen.getByRole('radio', { name: 'L, 89 × 119 mm' })).toBeChecked();
    expect(screen.getByTestId('prints-edit-untried')).toBeOnTheScreen();
    await user.press(screen.getByTestId('prints-edit-paper-postcard'));
    expect(screen.getByTestId('prints-edit-other-paper')).toHaveTextContent(/L, 89/);
    expect(screen.queryByTestId('prints-edit-untried')).not.toBeOnTheScreen();
  });

  it('moves the photo for a screen reader', async () => {
    const user = await withPhoto();
    const act = (actionName: string) =>
      fireEvent(screen.getByTestId('prints-edit-frame'), 'accessibilityAction', {
        nativeEvent: { actionName },
      });
    await act('closer');
    await act('left');
    await user.press(screen.getByTestId('prints-edit-print'));

    const { view } = print.mock.calls[0]?.[0] ?? {};
    expect(view.zoom).toBe(1.25);
    expect(view.x).toBeLessThan(0.5);
  });

  it('warns about a photo that is too small', async () => {
    jest.mocked(pickPhoto).mockResolvedValue({ uri: 'file:///s.jpg', width: 400, height: 600 });
    await withPhoto();

    expect(screen.getByTestId('prints-edit-small')).toBeOnTheScreen();
  });

  it('says when a photo cannot be opened, and does nothing when none is picked', async () => {
    jest.mocked(pickPhoto).mockRejectedValueOnce(new Error('decode failed'));
    jest.mocked(pickPhoto).mockResolvedValueOnce(null);
    await renderScreen();
    const user = userEvent.setup();

    await user.press(screen.getByTestId('prints-edit-choose'));
    expect(await screen.findByTestId('prints-edit-error')).toHaveTextContent(/could not be opened/);
    await user.press(screen.getByTestId('prints-edit-choose'));
    expect(screen.getByTestId('prints-edit-empty')).toBeOnTheScreen();
  });

  it('throws the picked copy away when the screen closes', async () => {
    await withPhoto();
    await screen.unmount();

    expect(forgetPhoto).toHaveBeenCalledWith(photo);
  });
});
