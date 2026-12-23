import { screen, userEvent } from '@testing-library/react-native';
import { Share } from 'react-native';

import { openTestDatabase } from '@/lib/db/testing';

import { YearScreen } from './index';
import { exercise, session } from '../../domain/test-data';
import { renderHealth, storeSession } from '../testing';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const user = userEvent.setup();

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
});

describe('YearScreen', () => {
  it('sums up and shares the year', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    storeSession(session('2026-12-15', [exercise('kb-swing', [[24, 10]])], { saunaMinutes: 30 }));
    storeSession(session('2025-12-16', [exercise('kb-swing', [[16, 10]])]));
    await renderHealth(<YearScreen />);
    expect(await screen.findByTestId('health-year-strength')).toBeOnTheScreen();
    await user.press(screen.getByTestId('health-year-share'));
    expect(share.mock.lastCall?.[0]).toMatchObject({ message: expect.stringContaining('My 2026') });
    await user.press(screen.getByTestId('health-year-earlier'));
    expect(screen.getByTestId('health-year-number')).toHaveTextContent('2025');
  });
});
