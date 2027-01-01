import { act, fireEvent, screen } from '@testing-library/react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { doneHaptic, failHaptic, knockHaptic, tapHaptic } from '@/lib/haptics';

import { BooksBomb } from './index';
import { rememberedManual, rememberManual, useMakeBombManual } from '../../data/bomb-queries';
import { type Answer, answerOf, type BombLevel, type Game, startGame } from '../../domain/bomb';
import { type BombKind, diceOf, kindNames, manualOf } from '../../domain/bomb-manual';
import { BookError } from '../../domain/problems';
import { renderScreen } from '../render';
import { fails, mutation } from '../test-data';

type Blocked = { repeat: () => void };
const mockPrevent: { enabled: boolean; callback: (blocked: Blocked) => void } = {
  enabled: false,
  callback: () => undefined,
};

jest.mock('../../data/bomb-queries');
jest.mock('@/lib/haptics');
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => undefined),
  deactivateKeepAwake: jest.fn(async () => undefined),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useIsFocused: () => true,
  usePreventRemove: (enabled: boolean, callback: (blocked: Blocked) => void) => {
    mockPrevent.enabled = enabled;
    mockPrevent.callback = callback;
  },
}));

const make = jest.fn();
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
/** Time as it passes on a phone: every look at the clock is drawn before the next one. */
async function pass(ms: number) {
  for (let passed = 0; passed < ms; passed += 100) await wait(100);
}
const clock = () => String(screen.getByTestId('books-bomb-clock').props.children);

/** The lot that gives a bomb with these kinds of puzzle, and that bomb. */
function bombWith(level: BombLevel, ...kinds: BombKind[]): { seed: number; game: Game } {
  for (let seed = 1; seed < 500; seed += 1) {
    const game = startGame(manualOf(47), level, 0, diceOf(seed));
    const has = game.puzzles.map(({ kind }) => kind);
    if (kinds.every((kind) => has.includes(kind))) return { seed, game };
  }
  throw new Error('No such bomb');
}

/** Starts a game whose bomb the test knows, because it draws the same lots. */
async function start(level: BombLevel, ...kinds: BombKind[]): Promise<Game> {
  const { seed, game } = bombWith(level, ...kinds);
  jest.spyOn(Math, 'random').mockImplementation(diceOf(seed));
  await press(`books-bomb-level-${level}`);
  await press('books-bomb-start');
  return game;
}

/** Waits until the clock ends in the digit, then touches the face. */
async function touchFaceAt(digit: number) {
  while (!clock().endsWith(String(digit))) await pass(1000);
  await touch('books-bomb-face');
}

/** A touch, and the blink the bomb rests after one that counted. */
async function touch(testID: string) {
  await press(testID);
  await wait(400);
}

/** Does what the people with the manual would say. */
async function solve(game: Game, at: number) {
  const puzzle = game.puzzles[at];
  if (!puzzle) throw new Error('No such puzzle');
  const answer: Answer = answerOf(game.manual, puzzle);
  await press(`books-bomb-tab-${at}`);
  expect(screen.getByTestId('books-bomb-name')).toHaveTextContent(kindNames[puzzle.kind]);
  if (answer.kind === 'wires') await touch(`books-bomb-wire-${answer.wire}`);
  if (answer.kind === 'symbols') {
    for (const key of answer.order) await touch(`books-bomb-symbol-${key}`);
  }
  if (answer.kind === 'knocks') await touch(`books-bomb-knock-${answer.key}`);
  if (answer.kind === 'face') for (const digit of answer.digits) await touchFaceAt(digit);
  if (answer.kind === 'words') for (const key of answer.keys) await touch(`books-bomb-word-${key}`);
  if (answer.kind === 'switches' && puzzle.kind === 'switches') {
    for (const [index, up] of answer.switches.entries()) {
      if (up !== puzzle.start[index]) await touch(`books-bomb-switch-${index}`);
    }
    await touch('books-bomb-confirm');
  }
  // The last one ends the game; any other says that it is solved.
  expect(screen.getByTestId(/^books-bomb-(solved|defused)$/)).toBeOnTheScreen();
}

const wrongWire = (game: Game, at: number) => {
  const answer = answerOf(game.manual, game.puzzles[at] as never);
  return ((answer.kind === 'wires' ? answer.wire : 0) + 1) % 3;
};

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2027-01-01T20:00:00') });
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest.mocked(useMakeBombManual).mockReturnValue(mutation(make));
  jest.mocked(rememberedManual).mockReturnValue(47);
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('before the bomb', () => {
  it('proposes the manual made last, and puts it on the Picco', async () => {
    await renderScreen(<BooksBomb />);
    expect(screen.getByTestId('books-bomb-screen')).toBeOnTheScreen();
    expect(screen.getByTestId('books-bomb-number').props.value).toBe('47');
    await press('books-bomb-make');
    const [input, options] = make.mock.calls[0] ?? [];
    expect(input).toMatchObject({ number: 47, signal: { aborted: false } });
    await act(async () => input.onProgress(0.5));
    expect(screen.getByText('Making the manual… 50 %')).toBeOnTheScreen();
    expect(screen.getByTestId('books-bomb-start')).toBeDisabled();
    await press('books-bomb-cancel');
    expect(input.signal.aborted).toBe(true);
    await act(async () => {
      options.onSuccess('b1');
      options.onSettled();
    });
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/books/send/[id]',
      params: { id: 'b1' },
    });
    expect(mockPrevent.enabled).toBe(false);
  });

  it('draws a number when none is remembered, and another one when asked', async () => {
    jest.mocked(rememberedManual).mockReturnValue(null);
    jest.spyOn(Math, 'random').mockReturnValue(0.5);
    await renderScreen(<BooksBomb />);
    expect(screen.getByTestId('books-bomb-number').props.value).toBe('500');
    jest.mocked(Math.random).mockReturnValue(0.1);
    await press('books-bomb-another');
    expect(screen.getByTestId('books-bomb-number').props.value).toBe('100');
    expect(screen.getByRole('button', { name: 'Start with manual 100' })).toBeEnabled();
  });

  it('takes only a number a manual can have', async () => {
    await renderScreen(<BooksBomb />);
    await fireEvent.changeText(screen.getByTestId('books-bomb-number'), '0');
    expect(screen.getByTestId('books-bomb-number-error')).toHaveTextContent(
      'A number from 1 to 999.',
    );
    expect(screen.getByTestId('books-bomb-start')).toBeDisabled();
    expect(screen.getByTestId('books-bomb-make')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('books-bomb-number'), '12');
    expect(screen.getByRole('button', { name: 'Put manual 12 on the Picco' })).toBeEnabled();
  });

  it('says how hard each level is, and what went wrong with the manual', async () => {
    const damaged = new BookError('damaged');
    jest.mocked(useMakeBombManual).mockReturnValue(mutation(fails(damaged), { error: damaged }));
    await renderScreen(<BooksBomb />);
    expect(screen.getByTestId('books-bomb-error')).toHaveTextContent(/damaged/);
    expect(screen.getByTestId('books-bomb-about')).toHaveTextContent('3 puzzles in 5 minutes.');
    await press('books-bomb-level-hard');
    expect(screen.getByTestId('books-bomb-about')).toHaveTextContent(
      '5 puzzles in 5 minutes. A mistake also takes 15 seconds.',
    );
  });
});

describe('a bomb', () => {
  it('ticks in the hand, keeps the screen awake, and is defused puzzle by puzzle', async () => {
    await renderScreen(<BooksBomb />);
    const game = await start('hard', 'wires', 'symbols', 'face', 'words', 'switches');
    expect(rememberManual).toHaveBeenCalledWith(47);
    expect(activateKeepAwakeAsync).toHaveBeenCalledWith('books-bomb');
    expect(mockPrevent.enabled).toBe(true);
    expect(clock()).toBe('5:00');
    expect(screen.getByRole('timer', { name: '5 minutes 0 seconds left' })).toBeOnTheScreen();
    expect(screen.getAllByRole('tab')).toHaveLength(5);
    jest.mocked(tapHaptic).mockClear();
    await pass(3000);
    expect(clock()).toBe('4:57');
    expect(tapHaptic).toHaveBeenCalledTimes(3);

    for (const at of game.puzzles.keys()) {
      expect(screen.queryByTestId('books-bomb-defused')).not.toBeOnTheScreen();
      await solve(game, at);
    }
    expect(doneHaptic).toHaveBeenCalledTimes(5);
    expect(failHaptic).not.toHaveBeenCalled();
    expect(screen.getByTestId('books-bomb-defused')).toHaveTextContent(
      /^Defused with \d:\d\d left\.$/,
    );
    expect(screen.getByText('Not a single mistake.')).toBeOnTheScreen();
    expect(deactivateKeepAwake).toHaveBeenCalledWith('books-bomb');
    expect(mockPrevent.enabled).toBe(false);
    // The clock stands still once it is over.
    jest.mocked(tapHaptic).mockClear();
    await wait(5000);
    expect(tapHaptic).not.toHaveBeenCalled();

    await press('books-bomb-again');
    expect(clock()).toBe('5:00');
    expect(screen.getAllByRole('tab')).toHaveLength(5);
  });

  it('leads from a solved puzzle to the next one', async () => {
    await renderScreen(<BooksBomb />);
    const game = await start('easy', 'wires');
    const at = game.puzzles.findIndex(({ kind }) => kind === 'wires');
    await solve(game, at);
    expect(screen.getByRole('tab', { name: /solved/ })).toBeOnTheScreen();
    await press('books-bomb-next');
    expect(screen.queryByTestId('books-bomb-solved')).not.toBeOnTheScreen();
    expect(screen.getByRole('tab', { selected: true })).not.toBe(
      screen.getByTestId(`books-bomb-tab-${at}`),
    );
  });

  it('shakes at a mistake and goes off at the third, with what the manual says', async () => {
    await renderScreen(<BooksBomb />);
    const game = await start('easy', 'wires', 'symbols');
    const at = game.puzzles.findIndex(({ kind }) => kind === 'wires');
    const wire = wrongWire(game, at);
    await press(`books-bomb-tab-${at}`);
    await touch(`books-bomb-wire-${wire}`);
    expect(failHaptic).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('1 of 3 mistakes')).toBeOnTheScreen();
    expect(screen.getByTestId(`books-bomb-wire-${wire}-cut`)).toBeOnTheScreen();
    expect(screen.getByTestId(`books-bomb-wire-${wire}`)).toBeDisabled();

    const symbols = game.puzzles.findIndex(({ kind }) => kind === 'symbols');
    const answer = answerOf(game.manual, game.puzzles[symbols] as never);
    const second = answer.kind === 'symbols' ? answer.order[1] : 0;
    await press(`books-bomb-tab-${symbols}`);
    await press(`books-bomb-symbol-${second}`);
    // Too soon after the mistake: a finger that bounced, not another mistake.
    await wait(100);
    await press(`books-bomb-symbol-${second}`);
    expect(screen.getByLabelText('2 of 3 mistakes')).toBeOnTheScreen();
    await wait(400);
    await press(`books-bomb-symbol-${second}`);
    expect(screen.getByTestId('books-bomb-boom')).toBeOnTheScreen();
    expect(screen.getByTestId('books-bomb-why')).toHaveTextContent('Three mistakes.');
    expect(knockHaptic).toHaveBeenCalledTimes(1);
    // Everything was left, each with its answer in the manual's words.
    expect(screen.getByTestId(`books-bomb-left-${at}`)).toHaveTextContent(/PRAVILO \d: .+SECI/);
    expect(screen.getByTestId(`books-bomb-left-${symbols}`)).toHaveTextContent(/REDOM: \d+, \d+/);
    expect(screen.getAllByTestId(/^books-bomb-left-\d+$/)).toHaveLength(3);
    expect(mockPrevent.enabled).toBe(false);

    await press('books-bomb-setup');
    expect(screen.getByTestId('books-bomb-number').props.value).toBe('47');
  });

  it('goes off at zero, also when the phone was locked meanwhile', async () => {
    await renderScreen(<BooksBomb />);
    await start('easy', 'wires');
    await wait(271_000);
    expect(clock()).toBe('0:29');
    // Twice a second in the last half minute.
    jest.mocked(tapHaptic).mockClear();
    await pass(2000);
    expect(tapHaptic).toHaveBeenCalledTimes(4);
    // Locked for ten minutes: no timer ran, the time went on.
    jest.setSystemTime(Date.now() + 600_000);
    await wait(100);
    expect(screen.getByTestId('books-bomb-why')).toHaveTextContent('Out of time.');
    expect(failHaptic).toHaveBeenCalledTimes(1);
    expect(deactivateKeepAwake).toHaveBeenCalled();
  });

  it('knocks into the hand while the clock keeps quiet, and shows it to who can not feel', async () => {
    await renderScreen(<BooksBomb />);
    const game = await start('easy', 'knocks');
    const at = game.puzzles.findIndex(({ kind }) => kind === 'knocks');
    const puzzle = game.puzzles[at];
    const [first, second] = puzzle?.kind === 'knocks' ? puzzle.knocks : [0, 0];
    await press(`books-bomb-tab-${at}`);
    await press('books-bomb-show-knocks');
    jest.mocked(tapHaptic).mockClear();
    await press('books-bomb-feel');
    expect(screen.getByText('KUCA…')).toBeOnTheScreen();
    // A second touch while it knocks does not start it again.
    await press('books-bomb-feel');
    await pass(500);
    expect(knockHaptic).toHaveBeenCalledTimes(1);
    await pass(5000);
    expect(knockHaptic).toHaveBeenCalledTimes(first + second);
    expect(screen.getByText('OSETI')).toBeOnTheScreen();
    // The clock ticked only after the last knock.
    expect(jest.mocked(tapHaptic).mock.calls.length).toBeLessThan(5);
    expect(jest.mocked(tapHaptic).mock.calls.length).toBeGreaterThan(0);
    await solve(game, at);
  });

  it('asks before a ticking bomb is left', async () => {
    await renderScreen(<BooksBomb />);
    await start('easy', 'wires');
    const repeat = jest.fn();
    await act(async () => mockPrevent.callback({ repeat }));
    const [title, , buttons = []] = jest.mocked(Alert.alert).mock.calls[0] ?? [];
    expect(title).toBe('Leave the bomb?');
    expect(buttons.map(({ text }) => text)).toEqual(['Stay', 'Leave']);
    expect(repeat).not.toHaveBeenCalled();
    await act(async () => buttons[1]?.onPress?.());
    expect(repeat).toHaveBeenCalledTimes(1);
    expect(mockPrevent.enabled).toBe(false);
  });
});
