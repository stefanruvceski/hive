import { act, screen } from '@testing-library/react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { hideSnackbar } from '@/components/ui/snackbar';
import { doneHaptic, failHaptic, tapHaptic } from '@/lib/haptics';

import { BooksKey } from './index';
import { useAddKeyPhotos, useClearKeyPool, useKeyPool, useMakeKey } from '../../data/key-queries';
import { BookError } from '../../domain/problems';
import { renderScreen } from '../render';
import { failed, fails, loaded, mutation, succeeds } from '../test-data';

type Blocked = { repeat: () => void };
const mockBack: { enabled: boolean; press: (event: Blocked) => void } = {
  enabled: false,
  press: () => undefined,
};

jest.mock('../../data/key-queries');
jest.mock('@/lib/haptics');
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(() => Promise.resolve()),
  deactivateKeepAwake: jest.fn(() => Promise.resolve()),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useIsFocused: () => true,
  usePreventRemove: (enabled: boolean, press: (event: Blocked) => void) => {
    mockBack.enabled = enabled;
    mockBack.press = press;
    return jest.fn();
  },
}));

const pool = (count: number) =>
  Array.from({ length: count }, (_, index) => `file:///kept/books-key/${index}.jpg`);
const add = jest.fn();
const clear = jest.fn();
const make = jest.fn();
let now = 0;

/** Key 7, row by row: Crni start. */
const SEVEN = {
  black: [2, 3, 4, 7, 9, 12, 16, 18],
  white: [0, 1, 5, 8, 13, 15, 17],
  neutral: 6,
  x: 10,
};
/** Key 163, for a table that plays together. */
const TOGETHER = {
  black: [1, 3, 5, 6, 8, 9, 12, 13, 15],
  neutral: [0, 4, 7, 10, 16, 17, 18],
  x: 2,
};

type User = Awaited<ReturnType<typeof renderScreen>>;

async function start(user: User, number: string) {
  await user.type(screen.getByTestId('books-key-number'), number);
  await user.press(screen.getByRole('button', { name: 'Play' }));
}

/** Looks at a photo, waits as long as a decision takes, and opens it. */
async function open(user: User, index: number) {
  await user.press(screen.getByTestId(`books-key-photo-${index}`));
  now += 1000;
  await user.press(screen.getByTestId('books-key-open'));
}

const answer = async (button: string) => {
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? [];
  await act(async () => buttons.find(({ text }) => text === button)?.onPress?.());
};

beforeEach(() => {
  jest.clearAllMocks();
  hideSnackbar();
  now = 1_700_000_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest.mocked(useKeyPool).mockReturnValue(loaded(pool(30)));
  jest.mocked(useAddKeyPhotos).mockReturnValue(mutation(add));
  jest.mocked(useClearKeyPool).mockReturnValue(mutation(clear));
  jest.mocked(useMakeKey).mockReturnValue(mutation(make));
});

describe('before a game', () => {
  it('says why it can not start: too few photos, then no number of a key', async () => {
    jest.mocked(useKeyPool).mockReturnValue(loaded(pool(12)));
    const user = await renderScreen(<BooksKey />);
    expect(screen.getByTestId('books-key-title')).toHaveTextContent('The Key');
    expect(screen.getByTestId('books-key-photos-value')).toHaveTextContent('12 photos');
    expect(screen.getByTestId('books-key-missing')).toHaveTextContent(
      'Add 8 photos more: a game needs 20.',
    );
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    await user.type(screen.getByTestId('books-key-number'), '7');
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    await screen.unmount();

    jest.mocked(useKeyPool).mockReturnValue(loaded(pool(20)));
    const again = await renderScreen(<BooksKey />);
    expect(screen.getByTestId('books-key-missing')).toHaveTextContent(/number of the key/);
    await again.type(screen.getByTestId('books-key-number'), '201');
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    await again.clear(screen.getByTestId('books-key-number'));
    await again.type(screen.getByTestId('books-key-number'), '8');
    expect(screen.getByTestId('books-key-about')).toHaveTextContent(
      'Key 8: two teams. Beli (white) start, as the page says.',
    );
    expect(screen.queryByTestId('books-key-missing')).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Play' })).toBeEnabled();
    await again.clear(screen.getByTestId('books-key-number'));
    await again.type(screen.getByTestId('books-key-number'), '163');
    expect(screen.getByTestId('books-key-about')).toHaveTextContent(
      'Key 163: everyone together. Find 9 photos in 7 clues.',
    );
  });

  it('adds photos to the pool, says how many came, and removes all only after a question', async () => {
    const user = await renderScreen(<BooksKey />);
    add.mockImplementation(succeeds({ added: 12, leftOut: 0 }));
    await user.press(screen.getByRole('button', { name: 'Add photos' }));
    // Room for 200 in all.
    expect(add).toHaveBeenCalledWith(170, expect.anything());
    expect(screen.getByText('12 photos added.')).toBeOnTheScreen();
    add.mockImplementation(succeeds({ added: 1, leftOut: 2 }));
    await user.press(screen.getByRole('button', { name: 'Add photos' }));
    expect(screen.getByText('1 photo added. 2 photos could not be opened.')).toBeOnTheScreen();
    // The picker closed without a photo: nothing to say.
    await act(async () => hideSnackbar());
    add.mockImplementation(succeeds(null));
    await user.press(screen.getByRole('button', { name: 'Add photos' }));
    expect(screen.queryByText(/added/)).not.toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Remove all' }));
    expect(Alert.alert).toHaveBeenCalledWith(
      'Remove all photos?',
      expect.stringContaining('gallery stays'),
      expect.anything(),
    );
    await answer('Cancel');
    expect(clear).not.toHaveBeenCalled();
    await user.press(screen.getByRole('button', { name: 'Remove all' }));
    await answer('Remove all');
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it('can not add to a full pool or empty an empty one, and shows what went wrong', async () => {
    jest.mocked(useKeyPool).mockReturnValue(loaded(pool(200)));
    await renderScreen(<BooksKey />);
    expect(screen.getByRole('button', { name: 'Add photos' })).toBeDisabled();
    await screen.unmount();

    jest.mocked(useKeyPool).mockReturnValue(loaded([]));
    const damaged = new BookError('damaged');
    jest.mocked(useMakeKey).mockReturnValue(mutation(fails(damaged), { error: damaged }));
    await renderScreen(<BooksKey />);
    expect(screen.getByRole('button', { name: 'Remove all' })).toBeDisabled();
    expect(screen.getByTestId('books-key-error')).toHaveTextContent(/damaged/);
    await screen.unmount();

    jest.mocked(useKeyPool).mockReturnValue(failed());
    await renderScreen(<BooksKey />);
    expect(screen.getByTestId('books-key-pool-error')).toBeOnTheScreen();
    expect(screen.queryByTestId('books-key-play')).not.toBeOnTheScreen();
  });

  it('makes the book with progress and Cancel, and takes it to the reader', async () => {
    const user = await renderScreen(<BooksKey />);
    await user.press(screen.getByRole('button', { name: 'Put the book on the Picco' }));
    const [input, options] = make.mock.calls[0] ?? [];
    expect(input).toMatchObject({ signal: { aborted: false } });
    await act(async () => input.onProgress(0.25));
    expect(screen.getByText('Making the book… 25 %')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(input.signal.aborted).toBe(true);
    await act(async () => {
      options.onError(new Error('Stopped'));
      options.onSettled();
    });
    await user.press(screen.getByTestId('books-key-make'));
    const [, second] = make.mock.calls[1] ?? [];
    await act(async () => {
      second.onSuccess('b1');
      second.onSettled();
    });
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/books/send/[id]',
      params: { id: 'b1' },
    });
  });
});

describe('a game of two teams', () => {
  it('shows 20 photos of the pool under the bar, and opens one only on purpose', async () => {
    const user = await renderScreen(<BooksKey />);
    await start(user, '7');
    expect(screen.getByTestId('books-key-board')).toBeOnTheScreen();
    // Only to look at: it says nothing to a screen reader.
    expect(screen.getByTestId('books-key-bar', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(activateKeepAwakeAsync).toHaveBeenCalledWith('books-key');
    const shown = Array.from(
      { length: 20 },
      (_, index) =>
        screen.getByTestId(`books-key-picture-${index}`, { includeHiddenElements: true }).props
          .source[0].uri,
    );
    expect(new Set(shown).size).toBe(20);
    expect(shown.every((uri) => pool(30).includes(uri))).toBe(true);
    expect(screen.queryByTestId('books-key-photo-20')).not.toBeOnTheScreen();
    expect(screen.getByTestId('books-key-count-black')).toHaveTextContent('▶ Crni 8');
    expect(screen.getByTestId('books-key-count-black')).toBeSelected();
    expect(screen.getByTestId('books-key-count-white')).toHaveTextContent('Beli 7');
    expect(screen.getByTestId('books-key-news')).toHaveTextContent(/^Crni start\./);
    expect(screen.getByRole('button', { name: 'End turn' })).toBeDisabled();

    // A tap only shows the photo large.
    await user.press(screen.getByRole('button', { name: 'Row 1, photo 3' }));
    expect(screen.getByTestId('books-key-large-photo').props.source[0].uri).toBe(shown[2]);
    expect(screen.queryByTestId('books-key-open-2')).not.toBeOnTheScreen();
    // A second tap right after it is the same tap twice.
    now += 200;
    await user.press(screen.getByRole('button', { name: 'Open for Crni' }));
    expect(screen.getByTestId('books-key-large')).toBeOnTheScreen();
    expect(tapHaptic).not.toHaveBeenCalled();
    await user.press(screen.getByRole('button', { name: 'Back to the photos' }));
    expect(screen.queryByTestId('books-key-large')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('books-key-open-2')).not.toBeOnTheScreen();

    await open(user, 2);
    expect(screen.queryByTestId('books-key-large')).not.toBeOnTheScreen();
    expect(screen.getByTestId('books-key-open-2')).toHaveTextContent('Crni');
    expect(screen.getByRole('button', { name: 'Row 1, photo 3, Crni' })).toBeOnTheScreen();
    expect(tapHaptic).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('books-key-count-black')).toHaveTextContent('▶ Crni 7');
    expect(screen.getByTestId('books-key-news')).toHaveTextContent(
      'Right. Crni go on, or end the turn.',
    );
    // An open photo can be looked at, not opened again.
    await user.press(screen.getByTestId('books-key-photo-2'));
    expect(screen.getByTestId('books-key-large-whose')).toHaveTextContent('Crni');
    expect(screen.queryByTestId('books-key-open')).not.toBeOnTheScreen();
    await user.press(screen.getByTestId('books-key-close'));

    await user.press(screen.getByRole('button', { name: 'End turn' }));
    expect(screen.getByTestId('books-key-count-white')).toHaveTextContent('▶ Beli 7');
    expect(screen.getByTestId('books-key-count-black')).not.toBeSelected();
    expect(screen.getByRole('button', { name: 'End turn' })).toBeDisabled();
    // A photo of nobody ends the turn, and so does one of the other team, which counts for them.
    await open(user, SEVEN.neutral);
    expect(screen.getByTestId('books-key-open-6')).toHaveTextContent('Nobody');
    expect(screen.getByTestId('books-key-news')).toHaveTextContent(
      /^Nobody’s photo\. Crni play now\./,
    );
    await open(user, SEVEN.white[0] ?? 0);
    expect(screen.getByTestId('books-key-count-white')).toHaveTextContent('▶ Beli 6');
    expect(screen.getByTestId('books-key-news')).toHaveTextContent(
      /^A photo of Beli\. Beli play now\./,
    );
    await screen.unmount();
    expect(deactivateKeepAwake).toHaveBeenCalledWith('books-key');
  }, 20_000);

  it('ends at once on the X: the other team wins, the whole key shows, and Again starts over', async () => {
    const user = await renderScreen(<BooksKey />);
    await start(user, '7');
    await open(user, SEVEN.x);
    expect(failHaptic).toHaveBeenCalledTimes(1);
    expect(tapHaptic).not.toHaveBeenCalled();
    expect(screen.getByTestId('books-key-end')).toBeOnTheScreen();
    expect(screen.getByTestId('books-key-winner')).toHaveTextContent('Beli win');
    expect(screen.getByTestId('books-key-why')).toHaveTextContent('Crni opened the X. Key 7.');
    expect(screen.getByTestId('books-key-open-10')).toHaveTextContent('X');
    expect(screen.getByTestId('books-key-open-0')).toHaveTextContent('Beli');
    expect(screen.getByTestId('books-key-open-2')).toHaveTextContent('Crni');
    expect(screen.getByTestId('books-key-open-6')).toHaveTextContent('Nobody');
    expect(screen.getAllByTestId(/^books-key-open-\d+$/)).toHaveLength(20);
    // Nothing to open any more, and nothing to ask on the way out.
    expect(screen.queryByRole('button', { name: /^Row/ })).not.toBeOnTheScreen();
    expect(screen.getByRole('img', { name: 'Row 3, photo 3, X' })).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Again' }));
    expect(screen.getByTestId('books-key-number').props.value).toBe('');
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    await start(user, '8');
    expect(screen.getByTestId('books-key-count-white')).toHaveTextContent('▶ Beli 8');
  });

  it('is won by the team that opens its last photo, and Done leaves', async () => {
    const user = await renderScreen(<BooksKey />);
    await start(user, '7');
    for (const index of SEVEN.black) await open(user, index);
    expect(screen.getByTestId('books-key-winner')).toHaveTextContent('Crni win');
    expect(screen.getByTestId('books-key-why')).toHaveTextContent(
      'All photos of Crni are open. Key 7.',
    );
    expect(tapHaptic).toHaveBeenCalledTimes(7);
    expect(doneHaptic).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole('button', { name: 'Done' }));
    expect(router.back).toHaveBeenCalledTimes(1);
  }, 20_000);

  it('asks before a game is left, by Back or by Leave, and closes a large photo first', async () => {
    const user = await renderScreen(<BooksKey />);
    // Nothing to lose before a game.
    expect(screen.getByTestId('books-key-screen')).toBeOnTheScreen();
    await start(user, '7');
    expect(mockBack.enabled).toBe(true);
    const repeat = jest.fn();

    await user.press(screen.getByTestId('books-key-photo-5'));
    await act(async () => mockBack.press({ repeat }));
    expect(screen.queryByTestId('books-key-large')).not.toBeOnTheScreen();
    expect(Alert.alert).not.toHaveBeenCalled();

    await act(async () => mockBack.press({ repeat }));
    expect(Alert.alert).toHaveBeenCalledWith(
      'Leave this game?',
      expect.stringContaining('not kept'),
      expect.anything(),
    );
    await answer('Keep playing');
    expect(screen.getByTestId('books-key-board')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Leave' }));
    await answer('Leave');
    // Back on the start screen, which Back then leaves like any other; the game itself is gone.
    expect(screen.getByTestId('books-key-screen')).toBeOnTheScreen();
    expect(repeat).not.toHaveBeenCalled();
  });
});

describe('a game played together', () => {
  it('counts the clues, and is won with all nine found', async () => {
    const user = await renderScreen(<BooksKey />);
    await start(user, '163');
    expect(screen.getByTestId('books-key-count-black')).toHaveTextContent('To find 9');
    expect(screen.queryByTestId('books-key-count-white')).not.toBeOnTheScreen();
    expect(screen.getByTestId('books-key-clues')).toHaveTextContent('Clues left 7');
    await user.press(screen.getByTestId('books-key-photo-1'));
    expect(screen.getByRole('button', { name: 'Open this photo' })).toBeOnTheScreen();
    await user.press(screen.getByTestId('books-key-close'));

    await open(user, TOGETHER.black[0] ?? 0);
    expect(screen.getByTestId('books-key-count-black')).toHaveTextContent('To find 8');
    await user.press(screen.getByRole('button', { name: 'End turn' }));
    expect(screen.getByTestId('books-key-clues')).toHaveTextContent('Clues left 6');
    expect(screen.getByTestId('books-key-news')).toHaveTextContent(
      'That word is spent. 6 clues are left.',
    );
    await open(user, TOGETHER.neutral[0] ?? 0);
    expect(screen.getByTestId('books-key-news')).toHaveTextContent(
      'Nobody’s photo. 5 clues are left.',
    );
    for (const index of TOGETHER.black.slice(1)) await open(user, index);
    expect(screen.getByTestId('books-key-winner')).toHaveTextContent('You won');
    expect(screen.getByTestId('books-key-why')).toHaveTextContent(
      'You found all nine photos. Key 163.',
    );
    expect(doneHaptic).toHaveBeenCalledTimes(1);
  }, 20_000);

  it('is lost when the clues run out, or on an X', async () => {
    const user = await renderScreen(<BooksKey />);
    await start(user, '163');
    await open(user, TOGETHER.black[0] ?? 0);
    for (const index of TOGETHER.neutral) await open(user, index);
    expect(screen.getByTestId('books-key-winner')).toHaveTextContent('You lost');
    expect(screen.getByTestId('books-key-why')).toHaveTextContent(
      'The clues ran out with 8 photos left. Key 163.',
    );
    expect(failHaptic).not.toHaveBeenCalled();

    await user.press(screen.getByRole('button', { name: 'Again' }));
    await start(user, '163');
    await open(user, TOGETHER.x);
    expect(screen.getByTestId('books-key-why')).toHaveTextContent('You opened an X. Key 163.');
    expect(failHaptic).toHaveBeenCalledTimes(1);
  }, 20_000);
});
