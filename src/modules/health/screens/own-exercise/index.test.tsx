import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { openTestDatabase } from '@/lib/db/testing';

import { ExerciseScreen } from '../exercise';
import { OwnExerciseScreen } from './index';
import { renderHealth } from '../testing';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('../../figure/figure-view', () => ({ FigureView: () => null }));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const user = userEvent.setup();
const params = (value: Record<string, string>) =>
  jest.mocked(useLocalSearchParams).mockReturnValue(value);

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
});

describe('OwnExerciseScreen', () => {
  it('makes an exercise that can be found, opened and removed', async () => {
    params({});
    const first = await renderHealth(<OwnExerciseScreen />);
    await user.type(screen.getByTestId('health-own-name'), 'Machine row');
    await user.press(screen.getByTestId('health-own-weights-0'));
    await user.press(screen.getByTestId('health-own-side'));
    await user.press(screen.getByTestId('health-own-muscle-lats'));
    await user.press(screen.getByTestId('health-own-like-kb-row'));
    await user.press(screen.getByTestId('health-own-save'));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    const [own] = first.getQueryData<{ id: string }[]>(['health', 'custom-exercises']) ?? [];
    const stored = own ?? { id: '' };
    await screen.unmount();

    params({ id: stored.id });
    await renderHealth(<ExerciseScreen />);
    expect(await screen.findByText('Machine row')).toBeOnTheScreen();
    await screen.unmount();
    await renderHealth(<OwnExerciseScreen />);
    await user.press(await screen.findByTestId('health-own-remove'));
    await waitFor(() =>
      expect(router.dismissTo).toHaveBeenCalledWith({
        pathname: '/health',
        params: { tab: 'train' },
      }),
    );
  });
});
