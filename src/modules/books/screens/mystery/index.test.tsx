import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Share } from 'react-native';

import { BooksMystery } from './index';
import {
  useAskMystery,
  useHasClaude,
  useMakeMystery,
  useTakePhoto,
} from '../../data/mystery-queries';
import { forgetPhoto } from '../../data/photo';
import { mysteryCases } from '../../domain/mystery-cases';
import { BookError } from '../../domain/problems';
import { renderScreen } from '../render';
import { fails, loaded, mutation } from '../test-data';

jest.mock('../../data/mystery-queries');
jest.mock('../../data/photo', () => ({ canTakePhoto: true, forgetPhoto: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useIsFocused: () => true,
  usePreventRemove: () => jest.fn(),
}));

const make = jest.fn();
let photos = 0;
/** Every photo is another one, as on a phone. */
const take = jest.fn((_source, { onSuccess, onSettled }) => {
  photos += 1;
  onSuccess(`file:///${photos}.jpg`);
  onSettled();
});

beforeEach(() => {
  jest.clearAllMocks();
  photos = 0;
  jest.mocked(useMakeMystery).mockReturnValue(mutation(make));
  jest.mocked(useTakePhoto).mockReturnValue(mutation(take));
  jest.mocked(useAskMystery).mockReturnValue(mutation());
  jest.mocked(useHasClaude).mockReturnValue(loaded(true));
});

type User = Awaited<ReturnType<typeof renderScreen>>;
async function addPeople(user: User, names: readonly string[]) {
  for (const [index, name] of names.entries()) {
    await user.press(screen.getByRole('button', { name: 'Take a photo of the next person' }));
    await user.type(screen.getByLabelText(`Name of person ${index + 1}`), name);
  }
}
const missing = () => screen.getByTestId('books-mystery-missing');

it('takes photos and names, makes the book and goes on to sending it', async () => {
  const user = await renderScreen(<BooksMystery />);
  expect(missing()).toHaveTextContent('Add at least 4 people.');
  await addPeople(user, ['Ana', 'Marko', 'Mila']);
  await user.press(screen.getByTestId('books-mystery-pick'));
  expect(take).toHaveBeenLastCalledWith('library', expect.anything());
  expect(missing()).toHaveTextContent('Everyone needs a name.');
  await user.type(screen.getByLabelText('Name of person 4'), 'ana ');
  expect(missing()).toHaveTextContent('Two people have the same name.');
  await user.type(screen.getByLabelText('Name of person 4'), 'Jo');
  expect(screen.queryByTestId('books-mystery-missing')).not.toBeOnTheScreen();

  await user.press(screen.getByRole('radio', { name: 'Lift ne radi' }));
  expect(screen.getByText(mysteryCases.lift.teaser)).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Put it on the Picco' }));
  const [input, options] = make.mock.calls[0] ?? [];
  expect(input.mystery).toBe(mysteryCases.lift);
  expect(input.players.map(({ photo }: { photo: string }) => photo)).toHaveLength(4);
  await act(async () => input.onProgress(0.4));
  expect(screen.getByText('Making the book… 40 %')).toBeOnTheScreen();
  await act(async () => {
    options.onSuccess('b1');
    options.onSettled();
  });
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/books/send/[id]',
    params: { id: 'b1' },
  });
  // Sending opens over this screen: no second book meanwhile.
  await user.press(screen.getByTestId('books-mystery-make'));
  expect(make).toHaveBeenCalledTimes(1);

  // The photos of friends do not stay behind, also of someone who was taken out.
  await user.press(screen.getByTestId('books-mystery-remove-1'));
  expect(screen.queryByLabelText('Name of person 4')).not.toBeOnTheScreen();
  await screen.unmount();
  expect(jest.mocked(forgetPhoto).mock.calls.map(([uri]) => uri)).toEqual([
    'file:///1.jpg',
    'file:///2.jpg',
    'file:///3.jpg',
    'file:///4.jpg',
  ]);
});

it('takes six at most, and stops making the book when asked', async () => {
  const user = await renderScreen(<BooksMystery />);
  await addPeople(user, ['A', 'B', 'C', 'D', 'E', 'F']);
  expect(screen.queryByTestId('books-mystery-take')).not.toBeOnTheScreen();
  await user.press(screen.getByTestId('books-mystery-make'));
  const [input, options] = make.mock.calls[0] ?? [];
  await user.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(input.signal.aborted).toBe(true);
  await act(async () => {
    options.onError(new Error('Stopped'));
    options.onSettled();
  });
  await user.press(screen.getByTestId('books-mystery-make'));
  expect(make).toHaveBeenCalledTimes(2);
});

it('plays a new case Claude wrote, and shows only its name', async () => {
  const written = JSON.stringify(mysteryCases.svadba);
  const ask = jest.fn((_wish, { onSuccess, onSettled }) => {
    onSuccess(written);
    onSettled();
  });
  jest.mocked(useAskMystery).mockReturnValue(mutation(ask));
  const user = await renderScreen(<BooksMystery />);
  await addPeople(user, ['A', 'B', 'C', 'D']);
  await user.press(screen.getByRole('radio', { name: 'A new one' }));
  expect(missing()).toHaveTextContent('Get the new case first.');
  await user.type(screen.getByLabelText('Your words'), 'Svadba');
  await user.press(screen.getByRole('button', { name: 'Ask Claude' }));
  expect(ask).toHaveBeenCalledWith('Svadba', expect.anything());
  expect(screen.getByTestId('books-mystery-written')).toHaveTextContent(/Tišina na svadbi/);
  expect(screen.queryByText(/flaster/)).not.toBeOnTheScreen();
  await user.press(screen.getByTestId('books-mystery-make'));
  expect(make.mock.calls[0]?.[0].mystery).toEqual(mysteryCases.svadba);
});

it('goes through the Claude app without a key', async () => {
  jest.mocked(useHasClaude).mockReturnValue(loaded(false));
  const share = jest.spyOn(Share, 'share').mockResolvedValue({
    action: 'sharedAction',
    activityType: undefined,
  });
  const user = await renderScreen(<BooksMystery />);
  await user.press(screen.getByTestId('books-mystery-case-new'));
  await user.press(screen.getByRole('button', { name: 'Send to Claude' }));
  expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('ANSWER FORMAT') });
  await user.paste(screen.getByTestId('books-mystery-answer'), 'Ne mogu.');
  expect(screen.getByTestId('books-mystery-unread')).toHaveTextContent(/no case/);
  await user.paste(screen.getByTestId('books-mystery-answer'), JSON.stringify(mysteryCases.mile));
  expect(screen.getByTestId('books-mystery-written')).toHaveTextContent(/ujaka Mileta/);
  expect(screen.queryByTestId('books-mystery-unread')).not.toBeOnTheScreen();
});

it('says what went wrong with a photo, the book and Claude', async () => {
  const noCamera = new BookError('no-camera');
  jest.mocked(useTakePhoto).mockReturnValue(mutation(fails(noCamera), { error: noCamera }));
  const damaged = new BookError('damaged');
  jest.mocked(useMakeMystery).mockReturnValue(mutation(fails(damaged), { error: damaged }));
  jest.mocked(useAskMystery).mockReturnValue(mutation(jest.fn(), { error: new Error('offline') }));
  const user = await renderScreen(<BooksMystery />);
  expect(screen.getByTestId('books-mystery-photo-error')).toHaveTextContent(/camera/);
  expect(screen.getByTestId('books-mystery-error')).toHaveTextContent(/damaged/);
  await user.press(screen.getByTestId('books-mystery-case-new'));
  expect(screen.getByTestId('books-mystery-ask-error')).toHaveTextContent(/Can’t reach Claude/);
});
