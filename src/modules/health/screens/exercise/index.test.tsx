import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { openTestDatabase } from '@/lib/db/testing';

import { ExerciseScreen } from './index';
import { readSessions } from '../../data/session-store';
import { exercise, session } from '../../domain/test-data';
import { renderHealth, storeSession } from '../testing';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('../../figure/figure-view', () => ({ FigureView: () => null }));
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

describe('ExerciseScreen', () => {
  it('shows how to do it and how it went, and adds it to today', async () => {
    storeSession({ ...legs, date: '2026-12-15' });
    params({ id: 'kb-goblet-squat' });
    await renderHealth(<ExerciseScreen />);
    // The library is read when the first exercise opens.
    expect(
      await screen.findByTestId('health-exercise-steps', {}, { timeout: 10_000 }),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('health-exercise-history-value')).toHaveTextContent('best 24 kg × 9');
    await user.press(screen.getByTestId('health-figure-view-side'));
    await user.press(screen.getByTestId('health-figure-play'));
    expect(screen.getByLabelText('Play')).toBeOnTheScreen();
    await user.press(screen.getByTestId('health-figure-slow'));
    await user.press(screen.getByTestId('health-bell-16'));
    expect(screen.getByTestId('health-bell-16')).toBeChecked();
    await user.press(screen.getByTestId('health-exercise-add'));
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    const open = readSessions().find((entry) => !entry.finished);
    expect(open).toMatchObject({ date: today, title: 'Legs' });
    expect(open?.exercises[0]?.exerciseId).toBe('kb-goblet-squat');
  }, 15_000);

  it('says what the best and the bells are counted in', async () => {
    const plank = exercise('kb-goblet-squat', [[0, 12]], { name: 'Goblet squat' });
    storeSession({ ...legs, date: '2026-12-15', exercises: [plank] });
    params({ id: 'kb-goblet-squat' });
    await renderHealth(<ExerciseScreen />);
    expect(await screen.findByTestId('health-exercise-history-value')).toHaveTextContent(
      'best 12 reps',
    );
    expect(screen.getByLabelText('16 kg')).toBeOnTheScreen();
  }, 15_000);
});
