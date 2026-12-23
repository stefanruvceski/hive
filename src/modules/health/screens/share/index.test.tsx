import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';

import { openTestDatabase } from '@/lib/db/testing';

import { ShareScreen } from './index';
import { sharePicture } from '../../data/share-picture';
import { exercise, session } from '../../domain/test-data';
import { renderHealth, storeSession } from '../testing';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('@/lib/secrets', () => jest.requireActual('../testing-mocks').mockSecrets());
jest.mock('../../data/share-picture', () => ({
  pictureSize: { width: 1080, height: 1350 },
  sharePicture: jest.fn(async () => undefined),
}));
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
});

describe('ShareScreen', () => {
  it('shares a picture in the chosen look', async () => {
    storeSession(legs);
    params({ date: today });
    await renderHealth(<ShareScreen />);
    await user.press(await screen.findByTestId('health-share-color-accent'));
    await waitFor(() => expect(screen.getByTestId('health-share-color-accent')).toBeChecked());
    await user.press(screen.getByTestId('health-share-send'));
    await act(async () => undefined);
    expect(sharePicture).toHaveBeenCalledWith(expect.anything(), 'hive-2026-12-22');
  });

  it('has nothing to share on an empty day', async () => {
    params({ date: today });
    await renderHealth(<ShareScreen />);
    expect(await screen.findByTestId('health-share-empty')).toBeOnTheScreen();
  });
});
