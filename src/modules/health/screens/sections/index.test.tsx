import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { openTestDatabase } from '@/lib/db/testing';

import { renderHealth, storedHealth } from '../testing';
import { SectionsScreen } from './index';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const user = userEvent.setup();
const data = storedHealth;

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
});

describe('SectionsScreen', () => {
  it('moves and hides sections', async () => {
    await renderHealth(<SectionsScreen />);
    await user.press(await screen.findByTestId('health-section-rings-up'));
    await user.press(screen.getByTestId('health-section-insights-on'));
    await user.press(screen.getByTestId('health-sections-tab-trends'));
    await user.press(await screen.findByTestId('health-section-month-down'));
    await waitFor(async () => {
      const { prefs } = await data();
      expect(prefs.week.order.slice(0, 3)).toEqual(['news', 'rings', 'today']);
      expect(prefs.week.hidden).toEqual(['insights']);
      expect(prefs.trends.order[1]).toBe('month');
    });
  });
});
