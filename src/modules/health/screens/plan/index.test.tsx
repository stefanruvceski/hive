import { screen, userEvent, waitFor, within } from '@testing-library/react-native';

import { openTestDatabase } from '@/lib/db/testing';

import { renderHealth, storedHealth } from '../testing';
import { readTime } from './components/plan-day-card';
import { PlanScreen } from './index';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const user = userEvent.setup();
const data = storedHealth;

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
});

describe('PlanScreen', () => {
  it('swaps, moves and edits days of one week only', async () => {
    await renderHealth(<PlanScreen />);
    await user.press(await screen.findByTestId('health-plan-day-1-swap'));
    await user.press(screen.getByTestId('health-plan-day-3-swap'));
    const day = (weekday: number) => within(screen.getByTestId(`health-plan-day-${weekday}`));
    await waitFor(() => expect(day(1).getByText('Rest + walk')).toBeOnTheScreen());
    await user.press(screen.getByTestId('health-plan-day-5-edit'));
    await user.press(screen.getByTestId('health-kind-rest'));
    await user.clear(screen.getByTestId('health-day-time'));
    await user.type(screen.getByTestId('health-day-time'), '7:30');
    await user.press(screen.getByTestId('health-day-save'));
    await waitFor(() => expect(day(5).getByText('07:30, Moderate intensity')).toBeOnTheScreen());
    await user.press(screen.getByTestId('health-plan-lighter'));
    const now = await data();
    expect([...now.weekPlans.keys()]).toEqual(['2026-12-21']);
    expect(now.plan[0]?.kind).toBe('swim-easy');
    await user.press(screen.getByTestId('health-plan-reset'));
    await waitFor(() => expect(day(1).getByText('Easy swim 2 km')).toBeOnTheScreen());
    await user.press(screen.getByTestId('health-plan-which-default'));
    await user.press(screen.getByTestId('health-plan-later'));
    await waitFor(async () => expect((await data()).plan[0]?.kind).toBe('strength-shoulders'));
  });

  it('reads times the way people write them', () => {
    expect(['6:05', '0605', '6.05', '25:00', 'x'].map(readTime)).toEqual(['06:05', '06:05', '06:05', null, null]); // prettier-ignore
  });
});
