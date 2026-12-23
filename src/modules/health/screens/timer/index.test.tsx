import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { useLocalSearchParams, usePreventRemove } from 'expo-router';

import { openTestDatabase } from '@/lib/db/testing';

import { renderHealth } from '../testing';
import { TimerScreen } from './index';
import { readSessions } from '../../data/session-store';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('expo-keep-awake', () => jest.requireActual('../testing-mocks').mockKeepAwake());
jest.mock('../../figure/figure-view', () => ({ FigureView: () => null }));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const user = userEvent.setup();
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
});
