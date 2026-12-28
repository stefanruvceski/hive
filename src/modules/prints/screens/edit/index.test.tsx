import { act, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router, usePreventRemove } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PrinterConnectionError } from '@/lib/local-printer';

import { PrintsEdit } from './index';
import {
  forgetPhotos,
  openSharedPhotos,
  type Picked,
  type PickedPhoto,
  pickPhotoFiles,
  pickPhotos,
} from '../../data/photo-files';
import { usePrinters, usePrinterStatus, usePrintPhoto } from '../../data/queries';
import { saveCaption, shareSheet, suggestLook } from '../../data/sheet-files';
import type { Sheet } from '../../domain/sheet';
import { loaded, metrics, mutation, printer } from '../test-data';

jest.mock('../../data/queries');
jest.mock('../../data/photo-files');
jest.mock('../../data/sheet-files');
jest.mock('expo-gl', () => ({ GLView: () => null }));
jest.mock('@expo/ui/community/slider', () => {
  const { View } = jest.requireActual('react-native');
  return { Slider: View };
});
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  usePreventRemove: jest.fn(() => () => undefined),
}));

const print = jest.fn();
const picked = (id: string, over: Partial<PickedPhoto> = {}): PickedPhoto => ({
  id,
  uri: `file:///${id}.jpg`,
  preview: `file:///${id}-small.jpg`,
  width: 3000,
  height: 4000,
  ...over,
});
const picks = (photos: PickedPhoto[], leftOut = 0) =>
  jest.mocked(pickPhotos).mockResolvedValueOnce({ photos, leftOut });

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(usePrinters).mockReturnValue(loaded([printer]));
  jest
    .mocked(usePrinterStatus)
    .mockReturnValue(loaded({ state: 'ready', problem: null, paper: 'postcard' }));
  jest.mocked(usePrintPhoto).mockReturnValue(mutation(print));
});

const renderEdit = (share?: string) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PrintsEdit share={share} />
    </SafeAreaProvider>,
  );

async function withPhotos(...photos: PickedPhoto[]) {
  picks(photos);
  await renderEdit();
  const user = userEvent.setup();
  await user.press(screen.getByTestId('prints-edit-choose'));
  await screen.findByTestId('prints-edit-sheet');
  return user;
}
const slide = (testID: string, value: number) =>
  fireEvent(screen.getByTestId(testID), 'valueChange', value);

/** Presses Print and gives back the sheet that would be printed. */
async function printed(user: ReturnType<typeof userEvent.setup>): Promise<Sheet> {
  await user.press(screen.getByTestId('prints-edit-print'));
  await waitFor(() => expect(print).toHaveBeenCalled());
  return print.mock.calls.at(-1)?.[0].sheet;
}

describe('one photo', () => {
  it('prints a wide photo on its side, as set up, once, and leaves without asking', async () => {
    const user = await withPhotos(picked('a', { width: 4000, height: 3000 }));

    await user.press(screen.getByTestId('prints-edit-tab-paper'));
    await user.press(screen.getByTestId('prints-edit-finish-border'));
    await user.press(screen.getByTestId('prints-edit-more'));
    await user.press(screen.getByTestId('prints-edit-more'));
    await user.press(screen.getByTestId('prints-edit-fewer'));
    const sheet = await printed(user);
    await user.press(screen.getByTestId('prints-edit-print'));

    expect(print).toHaveBeenCalledTimes(1);
    expect(print.mock.calls[0]?.[0]).toMatchObject({
      printer,
      copies: 2,
      files: { caption: null },
    });
    expect(sheet).toMatchObject({ sideways: true, finish: 'border', paper: 'postcard' });
    await act(() => print.mock.calls[0]?.[1].onSuccess());
    expect(router.back).toHaveBeenCalled();
    expect(usePreventRemove).toHaveBeenLastCalledWith(false, expect.anything());
  });

  it('keeps everything when the printer does not answer, so it can be tried again', async () => {
    const user = await withPhotos(picked('a'));
    await user.press(screen.getByTestId('prints-edit-tab-filters'));
    await user.press(screen.getByTestId('prints-edit-filter-mono'));
    await printed(user);

    await act(() => print.mock.calls[0]?.[1].onError(new PrinterConnectionError('unreachable')));
    expect(screen.getByTestId('prints-edit-error')).toHaveTextContent(/does not answer/);

    const again = await printed(user);
    expect(print).toHaveBeenCalledTimes(2);
    expect(again.photos[0]?.look.filter).toBe('mono');
  });

  it('takes the paper from the printer, and warns when another one is chosen', async () => {
    jest
      .mocked(usePrinterStatus)
      .mockReturnValue(loaded({ state: 'ready', problem: null, paper: 'l' }));
    const user = await withPhotos(picked('a'));
    await user.press(screen.getByTestId('prints-edit-tab-paper'));

    expect(screen.getByRole('radio', { name: 'L, 89 × 119 mm' })).toBeChecked();
    expect(screen.queryByTestId('prints-edit-untried')).not.toBeOnTheScreen();
    await user.press(screen.getByTestId('prints-edit-paper-postcard'));
    expect(screen.getByTestId('prints-edit-other-paper')).toHaveTextContent(/L, 89/);
    expect(screen.queryByTestId('prints-edit-untried')).not.toBeOnTheScreen();
    await user.press(screen.getByTestId('prints-edit-paper-card'));
    expect(screen.getByTestId('prints-edit-untried')).toBeOnTheScreen();
  });

  it('is adjusted, and one slide of a slider is undone in one step', async () => {
    const user = await withPhotos(picked('a'));
    await user.press(screen.getByTestId('prints-edit-turn'));
    await slide('prints-edit-brightness', 10.4);
    await slide('prints-edit-brightness', 35);
    expect(screen.getByTestId('prints-edit-brightness-value')).toHaveTextContent('+35');

    await user.press(screen.getByTestId('prints-edit-undo'));
    expect(screen.getByTestId('prints-edit-brightness-value')).toHaveTextContent('0');
    await user.press(screen.getByTestId('prints-edit-redo'));
    const sheet = await printed(user);
    expect(sheet.photos[0]).toMatchObject({ turns: 1, look: { brightness: 35 } });
  });

  it('takes what Auto suggests, or says that it did not work', async () => {
    jest.mocked(suggestLook).mockResolvedValueOnce({ contrast: 12 });
    const user = await withPhotos(picked('a'));
    await user.press(screen.getByTestId('prints-edit-auto'));
    await waitFor(() =>
      expect(screen.getByTestId('prints-edit-contrast-value')).toHaveTextContent('+12'),
    );

    jest.mocked(suggestLook).mockRejectedValueOnce(new Error('no context'));
    await user.press(screen.getByTestId('prints-edit-auto'));
    expect(await screen.findByTestId('prints-edit-error')).toHaveTextContent(/Auto did not work/);
  });

  it('becomes ID photos, with a word about the size', async () => {
    const user = await withPhotos(picked('a'));
    await user.press(screen.getByTestId('prints-edit-tab-layout'));
    await user.press(screen.getByTestId('prints-edit-layout-id'));

    expect(screen.getByTestId('prints-edit-id-note')).toHaveTextContent(/^8 photos/);
    await user.press(screen.getByTestId('prints-edit-id-50x50'));
    expect(screen.getByTestId('prints-edit-id-note')).toHaveTextContent(/^2 photos/);
    expect((await printed(user)).arrangement).toEqual({ kind: 'id', size: '50x50', photo: 'a' });
  });

  it('warns when it is too small for its place', async () => {
    await withPhotos(picked('a', { width: 400, height: 600 }));

    expect(screen.getByTestId('prints-edit-small')).toBeOnTheScreen();
  });

  it('is printed and shared with its caption', async () => {
    jest.mocked(saveCaption).mockResolvedValue('file:///caption.png');
    jest.mocked(shareSheet).mockResolvedValue();
    const user = await withPhotos(picked('a'));
    await user.press(screen.getByTestId('prints-edit-tab-text'));
    await user.type(screen.getByTestId('prints-edit-caption'), 'Tara');
    await user.press(screen.getByTestId('prints-edit-caption-place-top'));

    await user.press(screen.getByTestId('prints-edit-share'));
    await waitFor(() =>
      expect(shareSheet).toHaveBeenCalledWith(
        expect.objectContaining({
          caption: expect.objectContaining({ text: 'Tara', place: 'top' }),
        }),
        expect.objectContaining({ caption: 'file:///caption.png' }),
      ),
    );
    await printed(user);
    expect(print.mock.calls[0]?.[0].files.caption).toBe('file:///caption.png');
  });
});

describe('several photos', () => {
  const three = [picked('a'), picked('b'), picked('c')];

  it('are laid out from a template, swapped, and one is removed', async () => {
    const user = await withPhotos(...three);
    await user.press(screen.getByTestId('prints-edit-template-3-rows'));
    await user.press(screen.getByTestId('prints-edit-photo-1'));
    await user.press(screen.getByTestId('prints-edit-swap'));
    await user.press(screen.getByTestId('prints-edit-photo-3'));
    const swapped = await printed(user);
    expect(swapped.arrangement).toEqual({ kind: 'template', id: '3-rows' });
    expect(swapped.photos.map(({ id }) => id)).toEqual(['c', 'b', 'a']);

    await act(() => print.mock.calls[0]?.[1].onError(new Error('x')));
    await user.press(screen.getByTestId('prints-edit-photo-2'));
    await user.press(screen.getByTestId('prints-edit-remove'));
    expect((await printed(user)).photos.map(({ id }) => id)).toEqual(['c', 'a']);
  });

  it('are placed freely, moved without fingers, and brought to the front', async () => {
    const user = await withPhotos(...three);
    await user.press(screen.getByTestId('prints-edit-layout-free'));
    await user.press(screen.getByTestId('prints-edit-front'));
    await fireEvent(screen.getByTestId('prints-edit-sheet'), 'accessibilityAction', {
      nativeEvent: { actionName: 'closer' },
    });
    const before = await printed(user);
    const [first, second] = before.photos;

    expect(before.arrangement.kind).toBe('free');
    expect(first?.place.level).toBeGreaterThan(second?.place.level ?? 0);
    expect(first?.place.size).toBeGreaterThan(second?.place.size ?? 1);
  });

  it('get one look at once', async () => {
    const user = await withPhotos(...three);
    await user.press(screen.getByTestId('prints-edit-tab-filters'));
    await user.press(screen.getByTestId('prints-edit-filter-sepia'));
    await slide('prints-edit-strength', 60);
    await user.press(screen.getByTestId('prints-edit-filter-all'));

    for (const { look } of (await printed(user)).photos) {
      expect(look).toMatchObject({ filter: 'sepia', strength: 60 });
    }
  });

  it('can be added and replaced', async () => {
    const user = await withPhotos(picked('a'));
    picks([picked('b')]);
    await user.press(screen.getByTestId('prints-edit-add'));
    expect(await screen.findByTestId('prints-edit-photo-2')).toBeOnTheScreen();
    expect(pickPhotos).toHaveBeenLastCalledWith(8);

    picks([picked('z')]);
    await user.press(screen.getByTestId('prints-edit-replace'));
    await waitFor(() => expect(pickPhotos).toHaveBeenLastCalledWith(1));
    expect((await printed(user)).photos.map(({ id }) => id)).toEqual(['z', 'b']);
  });
});

describe('picking', () => {
  it('offers Files too, for the first photos and for more of them', async () => {
    await renderEdit();
    const user = userEvent.setup();
    jest.mocked(pickPhotoFiles).mockResolvedValueOnce({ photos: [picked('a')], leftOut: 0 });
    await user.press(screen.getByTestId('prints-edit-choose-files'));
    await screen.findByTestId('prints-edit-sheet');
    expect(pickPhotoFiles).toHaveBeenLastCalledWith(9);

    jest.mocked(pickPhotoFiles).mockResolvedValueOnce({ photos: [picked('b')], leftOut: 0 });
    await user.press(screen.getByTestId('prints-edit-add-files'));
    expect(await screen.findByTestId('prints-edit-photo-2')).toBeOnTheScreen();
    expect(pickPhotoFiles).toHaveBeenLastCalledWith(8);
    expect(pickPhotos).not.toHaveBeenCalled();
  });

  it('says what was left out, and stays when nothing could be opened', async () => {
    jest.mocked(pickPhotos).mockResolvedValueOnce(null);
    await renderEdit();
    const user = userEvent.setup();
    await user.press(screen.getByTestId('prints-edit-choose'));
    expect(screen.queryByTestId('prints-edit-error')).not.toBeOnTheScreen();

    picks([], 1);
    await user.press(screen.getByTestId('prints-edit-choose'));
    expect(await screen.findByTestId('prints-edit-error')).toHaveTextContent(/could not be opened/);
    expect(screen.getByTestId('prints-edit-empty')).toBeOnTheScreen();

    picks([picked('a')], 2);
    await user.press(screen.getByTestId('prints-edit-choose'));
    expect(await screen.findByTestId('prints-edit-error')).toHaveTextContent(/^2 photos left out/);
  });

  it('deletes every copy when the screen closes', async () => {
    await withPhotos(picked('a'), picked('b'));
    await screen.unmount();

    expect(forgetPhotos).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'a' }),
      expect.objectContaining({ id: 'b' }),
    ]);
  });
});

describe('photos shared from another app', () => {
  /** What the phone gives back is held until the test says so. */
  const sharing = () => {
    let give: (picked: Picked | null) => void = () => undefined;
    jest.mocked(openSharedPhotos).mockReturnValueOnce(
      new Promise((resolve) => {
        give = resolve;
      }),
    );
    return (value: Picked | null) => act(async () => give(value));
  };

  it('open by themselves, are only printed when asked, and lead to the list of prints', async () => {
    const give = sharing();
    await renderEdit('share-1');
    expect(screen.getByTestId('prints-edit-opening')).toBeOnTheScreen();
    expect(openSharedPhotos).toHaveBeenCalledWith('share-1', 9);

    await give({ photos: [picked('a'), picked('b')], leftOut: 1 });
    expect(screen.getByTestId('prints-edit-photo-2')).toBeOnTheScreen();
    expect(screen.getByTestId('prints-edit-error')).toHaveTextContent(/^1 photo left out/);
    expect(print).not.toHaveBeenCalled();

    const sheet = await printed(userEvent.setup());
    expect(sheet.photos.map(({ id }) => id)).toEqual(['a', 'b']);
    await act(() => print.mock.calls[0]?.[1].onSuccess());
    // Back would lead away from Prints, where nobody sees how the print goes.
    expect(router.replace).toHaveBeenCalledWith('/prints');
    expect(router.back).not.toHaveBeenCalled();
  });

  it('wait a moment for the printer to say which paper is in it', async () => {
    jest.useFakeTimers();
    const asking = { data: undefined, isLoading: true } as never;
    jest.mocked(usePrinterStatus).mockReturnValue(asking);
    const give = sharing();
    await renderEdit('share-1');
    await give({ photos: [picked('a')], leftOut: 0 });
    expect(screen.getByTestId('prints-edit-opening')).toBeOnTheScreen();

    jest
      .mocked(usePrinterStatus)
      .mockReturnValue(loaded({ state: 'ready', problem: null, paper: 'l' }));
    await screen.rerender(
      <SafeAreaProvider initialMetrics={metrics}>
        <PrintsEdit share="share-1" />
      </SafeAreaProvider>,
    );
    await fireEvent.press(screen.getByTestId('prints-edit-tab-paper'));
    expect(screen.getByRole('radio', { name: 'L, 89 × 119 mm' })).toBeChecked();
    expect(openSharedPhotos).toHaveBeenCalledTimes(1);
  });

  it('do not wait long for a printer that is off', async () => {
    jest.useFakeTimers();
    jest.mocked(usePrinterStatus).mockReturnValue({ data: undefined, isLoading: true } as never);
    const give = sharing();
    await renderEdit('share-1');
    await give({ photos: [picked('a')], leftOut: 0 });
    expect(screen.queryByTestId('prints-edit-sheet')).not.toBeOnTheScreen();

    await act(async () => jest.advanceTimersByTime(2000));
    expect(screen.getByTestId('prints-edit-sheet')).toBeOnTheScreen();
  });

  it('that are gone, or cannot be opened, leave the choice of others', async () => {
    const give = sharing();
    await renderEdit('from-before');
    await give(null);
    expect(screen.getByTestId('prints-edit-choose')).toBeEnabled();
    expect(screen.queryByTestId('prints-edit-error')).not.toBeOnTheScreen();
    await screen.unmount();

    const giveBroken = sharing();
    await renderEdit('share-2');
    await giveBroken({ photos: [], leftOut: 1 });
    expect(screen.getByTestId('prints-edit-error')).toHaveTextContent(/could not be opened/);
    expect(screen.getByTestId('prints-edit-choose')).toBeEnabled();
  });

  it('are deleted when they are ready only after the screen was closed', async () => {
    const give = sharing();
    await renderEdit('share-1');
    await screen.unmount();
    await give({ photos: [picked('late')], leftOut: 0 });

    expect(forgetPhotos).toHaveBeenLastCalledWith([expect.objectContaining({ id: 'late' })]);
  });
});
