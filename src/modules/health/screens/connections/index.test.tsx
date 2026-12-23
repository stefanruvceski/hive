import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { openTestDatabase } from '@/lib/db/testing';
import { readSecret, writeSecret } from '@/lib/secrets';

import { ConnectionsScreen } from './index';
import { fetchCoachModels } from '../../data/coach-client';
import { garminAccount, sendGarminCode, signInToGarmin } from '../../data/garmin-client';
import { checkIntervalsKey } from '../../data/intervals-client';
import { ServiceError } from '../../data/service-error';
import { renderHealth, storedHealth } from '../testing';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('@/lib/secrets', () => jest.requireActual('../testing-mocks').mockSecrets());
jest.mock('../../data/garmin-client');
jest.mock('../../data/garmin-personal');
jest.mock('../../data/intervals-client');
jest.mock('../../data/coach-client');
jest.mock('../../data/health-connect');
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const user = userEvent.setup();
const data = storedHealth;

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
  jest.mocked(readSecret).mockResolvedValue(null);
  jest.mocked(garminAccount).mockResolvedValue(null);
});

describe('ConnectionsScreen', () => {
  it('checks a key before keeping it', async () => {
    jest.mocked(checkIntervalsKey).mockRejectedValueOnce(new ServiceError('Refused.', true));
    await renderHealth(<ConnectionsScreen />);
    await user.press(await screen.findByTestId('health-key-intervals-edit'));
    await user.type(screen.getByTestId('health-key-intervals-field'), 'abc');
    await user.press(screen.getByTestId('health-key-intervals-save'));
    expect(await screen.findByTestId('health-key-intervals-error')).toHaveTextContent('Refused.');
    expect(writeSecret).not.toHaveBeenCalled();
    jest.mocked(checkIntervalsKey).mockResolvedValue('Me');
    await user.press(screen.getByTestId('health-key-intervals-save'));
    await waitFor(() => expect(writeSecret).toHaveBeenCalledWith('health.intervals', 'abc'));
  });

  it('signs in to Garmin with a code', async () => {
    jest.mocked(signInToGarmin).mockResolvedValue({ step: 'code', formToken: 'f' });
    jest.mocked(sendGarminCode).mockResolvedValue(undefined);
    await renderHealth(<ConnectionsScreen />);
    await user.press(await screen.findByTestId('health-garmin-in'));
    await user.type(screen.getByTestId('health-garmin-email'), 'me@example.com');
    await user.type(screen.getByTestId('health-garmin-password'), 'secret');
    expect(screen.getByTestId('health-garmin-password')).toHaveProp('secureTextEntry', true);
    await user.press(screen.getByTestId('health-garmin-submit'));
    await user.type(await screen.findByTestId('health-garmin-code'), '123456');
    await user.press(screen.getByTestId('health-garmin-continue'));
    await waitFor(() => expect(sendGarminCode).toHaveBeenCalledWith('me@example.com', '123456', 'f')); // prettier-ignore
  });

  it('disconnects, and offers the coach’s models', async () => {
    jest.mocked(readSecret).mockResolvedValue('key');
    jest.mocked(fetchCoachModels).mockResolvedValue([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]); // prettier-ignore
    await renderHealth(<ConnectionsScreen />);
    await user.press(await screen.findByTestId('health-model-b'));
    await waitFor(async () => expect((await data()).prefs.coachModel).toBe('b'));
    await user.press(screen.getByTestId('health-key-coach-remove'));
    await waitFor(() => expect(writeSecret).toHaveBeenCalledWith('health.coach', null));
  });

  it('offers to try again when the accounts can’t be read', async () => {
    jest.mocked(garminAccount).mockRejectedValueOnce(new Error('keychain'));
    await renderHealth(<ConnectionsScreen />);
    await user.press(await screen.findByTestId('health-accounts-error-retry'));
    jest.mocked(garminAccount).mockResolvedValue('me@example.com');
    await waitFor(() => expect(screen.getByTestId('health-garmin')).toBeOnTheScreen());
  });
});
