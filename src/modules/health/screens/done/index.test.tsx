import { screen, userEvent } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { openTestDatabase } from '@/lib/db/testing';

import { DoneScreen } from './index';
import { copySetsToWatch, garminAccount } from '../../data/garmin-client';
import { ServiceError } from '../../data/service-error';
import { readSession } from '../../data/session-store';
import { exercise, session } from '../../domain/test-data';
import { renderHealth, storeSession } from '../testing';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('@/lib/secrets', () => jest.requireActual('../testing-mocks').mockSecrets());
jest.mock('../../figure/figure-view', () => ({ FigureView: () => null }));
jest.mock('../../data/garmin-client');
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const today = '2026-12-22';
const user = userEvent.setup();
const params = (value: Record<string, string>) =>
  jest.mocked(useLocalSearchParams).mockReturnValue(value);
const legs = session(
  today,
  [exercise('kb-goblet-squat', [[24, 10], [24, 9]], { name: 'Goblet squat' })], // prettier-ignore
  { id: 'w1', startedAt: '2026-12-22T05:00:00Z', finishedAt: '2026-12-22T05:50:00Z' },
);

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
  jest.mocked(garminAccount).mockResolvedValue('me@example.com');
});

describe('DoneScreen', () => {
  beforeEach(() => {
    storeSession(legs);
    params({ id: 'w1' });
  });

  it('copies the sets into the watch’s workout', async () => {
    jest.mocked(copySetsToWatch).mockResolvedValue({
      body: { activityId: 1, exerciseSets: [] },
      phone: 2,
      watch: 2,
      paired: 2,
      workSeconds: 70,
      restSeconds: 180,
      rests: 1,
    });
    await renderHealth(<DoneScreen />);
    expect(await screen.findByTestId('health-done-lifted')).toHaveTextContent(/456/);
    await user.press(await screen.findByTestId('health-watch-copy'));
    expect(await screen.findByText('On your watch ✓')).toBeOnTheScreen();
    expect(screen.getByTestId('health-watch-status')).toHaveTextContent(/All 2 sets copied/);
    expect(readSession('w1')).toMatchObject({ workSeconds: 70, restSeconds: 180, rests: 1 });
    expect(readSession('w1')?.watchSyncedAt).not.toBeNull();
  });

  it('waits for the watch to sync, and explains errors', async () => {
    jest.mocked(copySetsToWatch).mockResolvedValueOnce(null);
    await renderHealth(<DoneScreen />);
    await user.press(await screen.findByTestId('health-watch-copy'));
    expect(await screen.findByTestId('health-watch-waiting')).toBeOnTheScreen();
    jest.mocked(copySetsToWatch).mockRejectedValueOnce(new ServiceError('It ran out.', true));
    await user.press(screen.getByTestId('health-watch-copy'));
    expect(await screen.findByTestId('health-watch-error')).toHaveTextContent('It ran out.');
    await user.press(screen.getByTestId('health-watch-again'));
    expect(router.push).toHaveBeenCalledWith('/health/connections');
    expect(readSession('w1')?.watchSyncedAt).toBeNull();
  });

  it('offers to try again when the sign-in can’t be read', async () => {
    jest.mocked(garminAccount).mockRejectedValueOnce(new Error('keychain'));
    await renderHealth(<DoneScreen />);
    await user.press(await screen.findByTestId('health-watch-error-retry'));
    expect(await screen.findByTestId('health-watch-copy')).toBeOnTheScreen();
  });

  it('asks to sign in first', async () => {
    jest.mocked(garminAccount).mockResolvedValue(null);
    await renderHealth(<DoneScreen />);
    await user.press(await screen.findByTestId('health-watch-connect'));
    expect(router.push).toHaveBeenCalledWith('/health/connections');
  });
});
