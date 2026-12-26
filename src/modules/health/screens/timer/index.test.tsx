import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';

import { renderHealth } from '../testing';
import { TimerScreen } from './index';
import { healthTimers } from '../../data/schema';
import { readSessions } from '../../data/session-store';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('expo-keep-awake', () => jest.requireActual('../testing-mocks').mockKeepAwake());
jest.mock('../../figure/figure-view', () => ({ FigureView: () => null }));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const user = userEvent.setup();
const storedTimers = () => getDb().select().from(healthTimers).all();
const params = (value: Record<string, string>) =>
  jest.mocked(useLocalSearchParams).mockReturnValue(value);

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
});

describe('TimerScreen', () => {
  it('counts rounds against the clock and logs them as sets', async () => {
    params({ id: 'push-pull-12' });
    await renderHealth(<TimerScreen />);
    await user.press(await screen.findByTestId('health-station-1-bell-24'));
    await user.press(screen.getByTestId('health-timer-start'));
    expect(screen.getByTestId('health-clock-phase')).toHaveTextContent('Get ready');
    await user.press(screen.getByTestId('health-clock-pause'));
    expect(screen.getByTestId('health-clock-phase')).toHaveTextContent('Paused');
    await user.press(screen.getByTestId('health-clock-pause'));
    // Five seconds to get to the bell.
    await waitFor(() => expect(screen.getByTestId('health-clock-lap')).toBeOnTheScreen(), {
      timeout: 8000,
      interval: 200,
    });
    for (let index = 0; index < 4; index += 1) {
      await user.press(screen.getByTestId('health-clock-lap'));
    }
    expect(screen.getByTestId('health-clock-exercise')).toHaveTextContent('One-arm row');
    // Back would lose the rounds: it asks first.
    expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(true);
    await user.press(screen.getByTestId('health-clock-end'));
    await waitFor(() => expect(readSessions()).toHaveLength(1));
    const [logged] = readSessions();
    expect(logged).toMatchObject({ title: 'Push and pull', finished: true });
    expect(logged?.exercises.map((entry) => entry.sets.length)).toEqual([2, 1, 1]);
    expect(logged?.exercises[1]?.sets[0]?.kg).toBe(24);
  }, 15_000);

  it('can be ended before anything is done, and then saves nothing', async () => {
    params({ id: 'push-pull-12' });
    await renderHealth(<TimerScreen />);
    await user.press(await screen.findByTestId('health-timer-start'));
    expect(screen.getByTestId('health-clock-end')).toBeEnabled();
    await user.press(screen.getByTestId('health-clock-end'));
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(readSessions()).toHaveLength(0);
  });

  it('does not log a set that was only going on when the time ran out', async () => {
    params({ id: 'push-pull-12' });
    await renderHealth(<TimerScreen />);
    await user.press(await screen.findByTestId('health-timer-start'));
    const start = Date.now();
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(start + 6_000);
    await screen.findByTestId('health-clock-lap');
    now.mockReturnValue(start + 14 * 60_000);
    expect(await screen.findByTestId('health-clock-finished')).toHaveTextContent(
      /No set was finished/,
    );
    now.mockRestore();
    await user.press(screen.getByTestId('health-clock-save'));
    expect(router.back).toHaveBeenCalled();
    expect(readSessions()).toHaveLength(0);
  });

  describe('closed by the phone in the middle', () => {
    /** Starts, does two stations and leaves the screen as a killed app does: without a word. */
    const interrupted = async () => {
      params({ id: 'push-pull-12' });
      await renderHealth(<TimerScreen />);
      await user.press(await screen.findByTestId('health-station-1-bell-24'));
      await user.press(screen.getByTestId('health-timer-start'));
      const start = Date.now();
      const now = jest.spyOn(Date, 'now');
      now.mockReturnValue(start + 6_000);
      await screen.findByTestId('health-clock-lap');
      await user.press(screen.getByTestId('health-clock-lap'));
      await user.press(screen.getByTestId('health-clock-lap'));
      now.mockRestore();
      await waitFor(() =>
        expect(storedTimers()[0]?.clock.done.reduce((sum, times) => sum + times, 0)).toBe(2),
      );
      const [draft] = storedTimers();
      await screen.unmount();
      await waitFor(() => expect(storedTimers()).toHaveLength(0));
      if (draft) getDb().insert(healthTimers).values(draft).run();
    };

    it('goes on where it was, with the same bells, and is saved whole', async () => {
      await interrupted();
      await renderHealth(<TimerScreen />);
      expect(await screen.findByTestId('health-timer-unfinished-value')).toHaveTextContent(
        '2 sets',
      );
      await user.press(screen.getByTestId('health-timer-continue'));
      expect(screen.getByTestId('health-clock-phase')).toHaveTextContent('Paused');
      // Back would lose what was done before, although nothing was done since.
      expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(true);
      await user.press(screen.getByTestId('health-clock-pause'));
      await user.press(screen.getByTestId('health-clock-lap'));
      await user.press(screen.getByTestId('health-clock-end'));
      await waitFor(() => expect(readSessions()).toHaveLength(1));
      const [logged] = readSessions();
      expect(logged?.exercises.map((entry) => entry.sets.length)).toEqual([1, 1, 1]);
      expect(logged?.exercises[1]?.sets[0]?.kg).toBe(24);
    });

    it('can be thrown away', async () => {
      await interrupted();
      await renderHealth(<TimerScreen />);
      await user.press(await screen.findByTestId('health-timer-discard'));
      await waitFor(() =>
        expect(screen.queryByTestId('health-timer-unfinished')).not.toBeOnTheScreen(),
      );
      expect(storedTimers()).toHaveLength(0);
    });
  });
});
