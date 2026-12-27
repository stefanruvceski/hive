import { act, screen, userEvent, waitFor } from '@testing-library/react-native';

import { openTestDatabase } from '@/lib/db/testing';

import { renderHealth, storedHealth } from '../testing';
import { GoalsScreen } from './index';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const user = userEvent.setup();
const data = storedHealth;

/** One tap as the phone delivers it; the promises of the change run, the screen is not drawn yet. */
const quickTap = async (button: { props: object }) => {
  (button.props as { onClick: (event: object) => void }).onClick({
    stopPropagation: () => undefined,
  });
  for (let turn = 0; turn < 50; turn += 1) await Promise.resolve();
};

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

  it('counts every quick tap', async () => {
    await renderHealth(<GoalsScreen />);
    const more = await screen.findByTestId('health-ring-steps-more');
    await act(async () => {
      for (let tap = 0; tap < 4; tap += 1) await quickTap(more);
    });
    await waitFor(async () =>
      expect((await data()).prefs.rings[0]).toEqual({ kind: 'steps', amount: 10_000 }),
    );
  });
});
