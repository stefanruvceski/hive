import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Platform } from 'react-native';

import { openTestDatabase } from '@/lib/db/testing';

import { WorkoutScreen } from './index';
import { sendWorkoutToWatch } from '../../data/garmin-client';
import { hideLiveWorkout, showLiveWorkout } from '../../data/live-workout';
import { readSession } from '../../data/session-store';
import { exercise, session } from '../../domain/test-data';
import { renderHealth, storeSession } from '../testing';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('expo-keep-awake', () => jest.requireActual('../testing-mocks').mockKeepAwake());
jest.mock('@/lib/secrets', () => jest.requireActual('../testing-mocks').mockSecrets());
jest.mock('../../data/garmin-client');
jest.mock('../../data/live-workout', () => ({
  showLiveWorkout: jest.fn(),
  hideLiveWorkout: jest.fn(),
  onLiveTick: () => () => undefined,
}));
jest.mock('../../figure/figure-view', () => ({ FigureView: () => null }));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const row = (id: string, name: string, kgs: number[]) => ({
  ...exercise(id, []),
  name,
  done: false,
  sets: kgs.map((kg) => ({ kg, reps: 8, done: false, warmup: false })),
});
const going = session(
  '2026-12-22',
  [row('kb-swing', 'Two-hand swing', [16, 16]), row('kb-row', 'One-arm row', [20])],
  { id: 'w1', finished: false, startedAt: new Date().toISOString() },
);
const before = session('2026-12-15', [
  exercise('kb-swing', [[16, 10], [16, 10]], { name: 'Two-hand swing' }), // prettier-ignore
]);

const user = userEvent.setup();
/** One tap as the phone delivers it, without waiting for the screen to be drawn. */
const tap = (button: { props: object }) =>
  (button.props as { onClick: (event: object) => void }).onClick({
    stopPropagation: () => undefined,
  });
const kg = (set: number) => screen.getByTestId(`health-set-${set}-kg`);

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
  storeSession(before);
  storeSession(going);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'w1' });
});

describe('WorkoutScreen', () => {
  it('ticks sets off, rests between them, and goes on to the next exercise', async () => {
    await renderHealth(<WorkoutScreen />);
    expect(await screen.findByText('Exercise 1 of 2')).toBeOnTheScreen();
    expect(screen.getByTestId('health-hint')).toHaveTextContent(
      'Last time 16 kg × 10. Take 20 kg today.',
    );
    expect(showLiveWorkout).toHaveBeenCalled();

    await user.press(screen.getByTestId('health-set-0-done'));
    expect(screen.getByTestId('health-set-0-done')).toBeChecked();
    expect(screen.getByTestId('health-rest-left')).toHaveTextContent('1:30');
    await user.press(screen.getByTestId('health-rest-skip'));
    expect(screen.queryByTestId('health-rest')).toBeNull();

    await user.press(screen.getByTestId('health-set-1-done'));
    // The exercise is done: how the last set felt decides the next bell.
    await user.press(screen.getByTestId('health-failure-yes'));
    await user.press(screen.getByTestId('health-workout-next'));
    expect(screen.getByTestId('health-exercise-name')).toHaveTextContent('One-arm row');
    await waitFor(() =>
      expect(readSession('w1')?.exercises[0]).toMatchObject({ done: true, toFailure: false }),
    );
  });

  // A borderless ripple moves the whole background to the parent on Android: no circle to tap.
  it('keeps the ripple of a check inside its circle on Android', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    await renderHealth(<WorkoutScreen />);
    const check = await screen.findByTestId('health-set-0-done');
    os.restore();
    expect(check).toHaveProp('nativeBackgroundAndroid', expect.objectContaining({ borderless: false })); // prettier-ignore
  });

  it('changes weight and reps with the bells the user has', async () => {
    await renderHealth(<WorkoutScreen />);
    await screen.findByTestId('health-sets');
    await user.press(screen.getByTestId('health-set-0-kg-more'));
    expect(kg(0)).toHaveTextContent('20 kg');
    expect(kg(1)).toHaveTextContent('20 kg');
    await user.press(screen.getByTestId('health-set-0-reps-less'));
    expect(screen.getByTestId('health-set-0-reps')).toHaveTextContent('7 reps');
    await user.press(screen.getByTestId('health-set-add'));
    expect(kg(2)).toHaveTextContent('20 kg');
    await user.press(screen.getByTestId('health-set-drop'));
    expect(screen.queryByTestId('health-set-2')).toBeNull();
    await waitFor(() => expect(readSession('w1')?.exercises[0]?.sets[0]).toMatchObject({ kg: 20, reps: 7 })); // prettier-ignore
  });

  it('finishes with the sauna, keeps only what was ticked, and shows the result', async () => {
    await renderHealth(<WorkoutScreen />);
    await user.press(await screen.findByTestId('health-set-0-done'));
    await user.press(screen.getByTestId('health-workout-finish'));
    expect(screen.getByTestId('health-finish-left')).toHaveTextContent(
      '2 sets not ticked will be left out.',
    );
    // Tuesday's plan has a sauna.
    expect(screen.getByTestId('health-finish-sauna-value')).toHaveTextContent('20 min');
    await user.press(screen.getByTestId('health-finish-sauna-less'));
    await user.press(screen.getByTestId('health-finish-save'));
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/health/done/[id]',
        params: { id: 'w1' },
      }),
    );
    const stored = readSession('w1');
    expect(stored).toMatchObject({ finished: true, saunaMinutes: 15 });
    expect(stored?.exercises.flatMap((entry) => entry.sets)).toHaveLength(1);
  });

  it('removes an exercise and brings it back, and sends the plan to the watch', async () => {
    jest.mocked(sendWorkoutToWatch).mockResolvedValue(undefined);
    await renderHealth(<WorkoutScreen />);
    await screen.findByTestId('health-sets');
    await user.press(screen.getByTestId('health-workout-menu'));
    await user.press(await screen.findByTestId('health-workout-remove'));
    expect(await screen.findByText('Exercise 1 of 1')).toBeOnTheScreen();
    await user.press(screen.getByTestId('health-workout-menu'));
    await user.press(await screen.findByTestId('health-workout-send'));
    await waitFor(() => expect(sendWorkoutToWatch).toHaveBeenCalled());
  });

  it('asks before deleting', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    await renderHealth(<WorkoutScreen />);
    await screen.findByTestId('health-sets');
    await user.press(screen.getByTestId('health-workout-menu'));
    await user.press(await screen.findByTestId('health-workout-delete'));
    expect(readSession('w1')).not.toBeNull();
    alert.mock.lastCall?.[2]?.[1]?.onPress?.();
    await waitFor(() => expect(readSession('w1')).toBeNull());
  });

  it('says so when the workout is gone', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'nope' });
    await renderHealth(<WorkoutScreen />);
    expect(await screen.findByTestId('health-workout-gone')).toBeOnTheScreen();
    expect(hideLiveWorkout).not.toHaveBeenCalled();
  });

  // The figure keeps the phone busy: both taps wait, and come before the screen is drawn again.
  it('keeps every one of two quick taps', async () => {
    await renderHealth(<WorkoutScreen />);
    const more = await screen.findByTestId('health-set-0-reps-more');
    const checks = [0, 1].map((set) => screen.getByTestId(`health-set-${set}-done`));
    await act(async () => {
      for (const button of [more, more, ...checks]) tap(button);
    });
    await waitFor(() =>
      expect(readSession('w1')?.exercises[0]?.sets).toMatchObject([
        { reps: 10, done: true },
        { reps: 8, done: true },
      ]),
    );
    expect(screen.getByTestId('health-set-0-reps')).toHaveTextContent('10 reps');
  });

  it('keeps the note when the sheet is closed to tick one more set', async () => {
    await renderHealth(<WorkoutScreen />);
    await user.press(await screen.findByTestId('health-workout-finish'));
    await user.type(screen.getByTestId('health-finish-note'), 'Left knee');
    await user.press(screen.getByTestId('health-finish-sauna-less'));
    await user.press(screen.getByTestId('health-finish-backdrop'));
    // Leaving the workout now would not lose it either.
    await waitFor(() => expect(readSession('w1')?.note).toBe('Left knee'));
    await user.press(screen.getByTestId('health-set-0-done'));
    await user.press(screen.getByTestId('health-workout-finish'));
    expect(screen.getByTestId('health-finish-note')).toHaveDisplayValue('Left knee');
    expect(screen.getByTestId('health-finish-sauna-value')).toHaveTextContent('15 min');
  });

  it('corrects a finished workout without a rest, a sauna nobody took, or a second result', async () => {
    storeSession({ ...going, id: 'w2', finished: true, finishedAt: new Date().toISOString() });
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'w2' });
    await renderHealth(<WorkoutScreen />);
    await user.press(await screen.findByTestId('health-set-0-done'));
    expect(screen.queryByTestId('health-rest')).toBeNull();
    await user.press(screen.getByTestId('health-workout-finish'));
    expect(screen.getByTestId('health-finish-sauna-value')).toHaveTextContent('None');
    await user.press(screen.getByTestId('health-finish-save'));
    // Its results are right under this screen.
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(router.push).not.toHaveBeenCalled();
    expect(readSession('w2')?.saunaMinutes).toBe(0);
  });
});
