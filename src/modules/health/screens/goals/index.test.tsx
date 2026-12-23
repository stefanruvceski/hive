import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { openTestDatabase } from '@/lib/db/testing';

import { renderHealth, storedHealth } from '../testing';
import { GoalsScreen } from './index';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const user = userEvent.setup();
const data = storedHealth;

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
});

describe('GoalsScreen', () => {
  it('changes, adds and removes rings', async () => {
    await renderHealth(<GoalsScreen />);
    await user.press(await screen.findByTestId('health-ring-steps-more'));
    await user.press(screen.getByTestId('health-ring-sleep-remove'));
    await user.press(await screen.findByTestId('health-ring-add-sauna'));
    await user.press(screen.getByTestId('health-goal-zone2-less'));
    await waitFor(async () => {
      const { prefs } = await data();
      expect(prefs.rings).toEqual([
        { kind: 'steps', amount: 8500 },
        { kind: 'minutes', amount: 45 },
        { kind: 'sauna', amount: 15 },
      ]);
      expect(prefs.goals[1]).toEqual({ kind: 'zone2', amount: 140 });
    });
  });
});
