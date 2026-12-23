import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { openTestDatabase } from '@/lib/db/testing';

import { renderHealth, storedHealth } from '../testing';
import { RemindersScreen } from './index';
import { hasNoticePermission } from '../../data/notice-notifications';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('../../data/notice-notifications');
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const user = userEvent.setup();
const data = storedHealth;

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
  jest.mocked(hasNoticePermission).mockResolvedValue(true);
});

describe('RemindersScreen', () => {
  it('switches reminders and says when the phone blocks them', async () => {
    jest.mocked(hasNoticePermission).mockResolvedValue(false);
    await renderHealth(<RemindersScreen />);
    expect(await screen.findByTestId('health-reminders-off')).toBeOnTheScreen();
    await user.press(screen.getByTestId('health-notice-evening'));
    await user.press(screen.getByTestId('health-news-badge'));
    await waitFor(async () => {
      const { prefs } = await data();
      expect(prefs.notices).toEqual({ evening: false });
      expect(prefs.news).toEqual({ badge: false });
    });
  });
});
