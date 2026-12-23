import { waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { openTestDatabase } from '@/lib/db/testing';

import { StartScreen } from './index';
import { readSessions } from '../../data/session-store';
import { renderHealth } from '../testing';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
});

describe('StartScreen', () => {
  it('opens today’s workout at once', async () => {
    await renderHealth(<StartScreen />);
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(readSessions()).toHaveLength(1);
  });
});
