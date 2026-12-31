import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { hideSnackbar } from '@/components/ui/snackbar';
import { canReachReaders, ReaderConnectionError } from '@/lib/local-reader';

import { BooksSend } from './index';
import { useBooxAccount } from '../../data/account-queries';
import {
  useIsSending,
  useLastReader,
  useReaders,
  useSendOverWifi,
  useSendThroughCloud,
} from '../../data/send-queries';
import { useBookItem } from '../../data/shelf-queries';
import { BooxError } from '../../domain/boox';
import { renderScreen } from '../render';
import { fails, item, loaded, mutation, succeeds } from '../test-data';

jest.mock('../../data/shelf-queries');
jest.mock('../../data/send-queries');
jest.mock('../../data/account-queries');
jest.mock('@/lib/local-reader', () => ({
  ...jest.requireActual('@/lib/local-reader'),
  canReachReaders: jest.fn(),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  usePreventRemove: () => jest.fn(),
}));

const picco = { name: 'My Picco', host: '192.168.1.30' };
const wifi = jest.fn();
const cloud = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  hideSnackbar();
  jest.mocked(canReachReaders).mockReturnValue(true);
  jest.mocked(useBookItem).mockReturnValue(loaded(item()));
  jest.mocked(useReaders).mockReturnValue(loaded([picco]));
  jest.mocked(useLastReader).mockReturnValue(loaded(null));
  jest.mocked(useBooxAccount).mockReturnValue(loaded(null));
  jest.mocked(useIsSending).mockReturnValue(false);
  jest.mocked(useSendOverWifi).mockReturnValue(mutation(wifi));
  jest.mocked(useSendThroughCloud).mockReturnValue(mutation(cloud));
});

it('sends to the reader it found, once, with progress, and closes', async () => {
  const user = await renderScreen(<BooksSend id="b1" />);
  const reader = screen.getByRole('button', { name: 'My Picco, Send' });
  await user.press(reader);
  const [input, options] = wifi.mock.calls[0] ?? [];
  expect(input).toMatchObject({ host: picco.host, item: { id: 'b1' } });
  expect(screen.getByTestId('books-send-progress')).toHaveTextContent('Getting it ready…');
  expect(screen.queryByTestId('books-reader-192.168.1.30')).not.toBeOnTheScreen();

  await act(async () => input.onProgress(0.42));
  expect(screen.getByTestId('books-send-progress')).toHaveTextContent('Sending… 42 %');
  await act(async () => input.onProgress(1));
  expect(screen.getByTestId('books-send-progress')).toHaveTextContent(/Almost done/);
  await act(async () => options.onSuccess());
  expect(wifi).toHaveBeenCalledTimes(1);
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Seobe is on the Picco.')).toBeOnTheScreen();
});

it('explains why an older reader may not open the book, where that can happen', async () => {
  await renderScreen(<BooksSend id="b1" />);
  expect(screen.getByTestId('books-send-epub-hint')).toHaveTextContent(/Open Failed.*update/);
  await screen.unmount();
  for (const over of [{ format: 'opub' }, { kind: 'picture', format: 'jpg' }] as const) {
    jest.mocked(useBookItem).mockReturnValue(loaded(item(over)));
    await renderScreen(<BooksSend id="b1" />);
    expect(screen.queryByTestId('books-send-epub-hint')).not.toBeOnTheScreen();
    await screen.unmount();
  }
});

it('stops when asked, without a word of failure', async () => {
  const user = await renderScreen(<BooksSend id="b1" />);
  await user.press(screen.getByTestId('books-reader-192.168.1.30'));
  const [input, options] = wifi.mock.calls[0] ?? [];
  await user.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(input.signal.aborted).toBe(true);
  await act(async () => options.onError(new ReaderConnectionError('canceled')));
  expect(screen.queryByTestId('books-send-error')).not.toBeOnTheScreen();
  expect(screen.getByTestId('books-reader-192.168.1.30')).toBeOnTheScreen();
});

it('warns before a second try when the first may have arrived', async () => {
  jest
    .mocked(useSendOverWifi)
    .mockReturnValue(mutation(fails(new ReaderConnectionError('no-answer'))));
  const user = await renderScreen(<BooksSend id="b1" />);
  await user.press(screen.getByTestId('books-reader-192.168.1.30'));
  expect(screen.getByTestId('books-send-error')).toHaveTextContent(/Look at the Picco before/);
  expect(router.back).not.toHaveBeenCalled();
});

it('takes a typed address, but only a real one', async () => {
  jest.mocked(useReaders).mockReturnValue(loaded([]));
  const user = await renderScreen(<BooksSend id="b1" />);
  expect(screen.getByTestId('books-send-search')).toHaveTextContent(/No Picco found/);
  await user.type(screen.getByLabelText('Address'), 'picco');
  await user.press(screen.getByTestId('books-send-to-address'));
  expect(screen.getByTestId('books-send-address-error')).toBeOnTheScreen();
  await user.clear(screen.getByLabelText('Address'));
  await user.type(screen.getByLabelText('Address'), '192.168.1.44');
  await user.press(screen.getByTestId('books-send-to-address'));
  expect(wifi.mock.calls[0]?.[0]).toMatchObject({ host: '192.168.1.44' });
});

it('offers the reader from last time while the search finds none', async () => {
  jest.mocked(useLastReader).mockReturnValue(loaded('192.168.1.30'));
  await renderScreen(<BooksSend id="b1" />);
  // Found by the search too: listed once.
  expect(screen.queryByTestId('books-reader-last')).not.toBeOnTheScreen();
  await screen.unmount();
  jest.mocked(useReaders).mockReturnValue(loaded(undefined, { isFetching: true }));
  const user = await renderScreen(<BooksSend id="b1" />);
  await user.press(screen.getByTestId('books-reader-last'));
  expect(wifi.mock.calls[0]?.[0]).toMatchObject({ host: '192.168.1.30' });
});

it('sends through the cloud with an account, and offers to connect one without', async () => {
  const user = await renderScreen(<BooksSend id="b1" />);
  await user.press(screen.getByTestId('books-send-connect'));
  expect(router.push).toHaveBeenCalledWith('/books/account');
  await screen.unmount();

  jest.mocked(useBooxAccount).mockReturnValue(loaded('me@example.com'));
  jest.mocked(useSendThroughCloud).mockReturnValue(mutation(succeeds()));
  const again = await renderScreen(<BooksSend id="b1" />);
  await again.press(screen.getByTestId('books-send-cloud'));
  expect(screen.getByText(/open Transfer and then Cloud/)).toBeOnTheScreen();
  await screen.unmount();

  jest.mocked(useSendThroughCloud).mockReturnValue(mutation(fails(new BooxError('offline'))));
  const last = await renderScreen(<BooksSend id="b1" />);
  await last.press(screen.getByTestId('books-send-cloud'));
  expect(screen.getByTestId('books-send-error')).toHaveTextContent(/Can’t reach BOOX/);
});

it('says on iOS that Wi-Fi is not for it yet, and waits for another send', async () => {
  jest.mocked(canReachReaders).mockReturnValue(false);
  await renderScreen(<BooksSend id="b1" />);
  expect(screen.getByTestId('books-send-unsupported')).toBeOnTheScreen();
  await screen.unmount();
  jest.mocked(useIsSending).mockReturnValue(true);
  await renderScreen(<BooksSend id="b1" />);
  expect(screen.getByTestId('books-send-progress')).toHaveTextContent(/Another book is on its way/);
  expect(screen.queryByTestId('books-send-cancel')).not.toBeOnTheScreen();
});

it.each([
  [{ isFetching: true }, /Searching/],
  [{ isError: true }, /did not work/],
  [{ isError: true, error: new ReaderConnectionError('hidden') }, /A Picco answers/],
])('says how the search goes (%j)', async (over, text) => {
  jest.mocked(useReaders).mockReturnValue(loaded(undefined, over));
  await renderScreen(<BooksSend id="b1" />);
  expect(screen.getByTestId('books-send-search')).toHaveTextContent(text);
});
