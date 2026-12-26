import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { useLocalSearchParams, usePreventRemove } from 'expo-router';
import { Share } from 'react-native';

import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readSecret } from '@/lib/secrets';

import { renderHealth } from '../testing';
import { CoachScreen } from './index';
import { askCoach } from '../../data/coach-client';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('@/lib/secrets', () => jest.requireActual('../testing-mocks').mockSecrets());
jest.mock('../../data/coach-client');
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const user = userEvent.setup();

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
  jest.mocked(readSecret).mockResolvedValue(null);
  jest.mocked(useLocalSearchParams).mockReturnValue({});
});

describe('CoachScreen', () => {
  it('answers with a key', async () => {
    jest.mocked(readSecret).mockResolvedValue('key');
    jest.mocked(askCoach).mockResolvedValue('Today:\n• Swing 24 kg');
    await renderHealth(<CoachScreen />);
    await user.press(await screen.findByTestId('health-coach-ask'));
    expect(await screen.findByText('Swing 24 kg')).toBeOnTheScreen();
  });

  it('goes through the Claude app without one', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    jest.mocked(useLocalSearchParams).mockReturnValue({ kind: 'week', date: '2026-12-21' });
    await renderHealth(<CoachScreen />);
    await user.press(await screen.findByTestId('health-coach-send'));
    expect(share.mock.lastCall?.[0]).toMatchObject({
      message: expect.stringContaining('My data:'),
    });
    await user.type(screen.getByTestId('health-coach-answer'), 'Keep going');
    await user.press(screen.getByTestId('health-coach-keep'));
    await waitFor(() =>
      expect(
        within(screen.getByTestId('health-coach-note')).getByText('Keep going'),
      ).toBeOnTheScreen(),
    );
  });

  it('keeps a pasted answer while the other review is looked at, and asks before Back', async () => {
    await renderHealth(<CoachScreen />);
    await user.type(await screen.findByTestId('health-coach-answer'), 'Sleep more');
    expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(true);
    await user.press(screen.getByTestId('health-coach-kind-week'));
    expect(screen.getByTestId('health-coach-answer')).toHaveDisplayValue('');
    await user.press(screen.getByTestId('health-coach-kind-day'));
    expect(screen.getByTestId('health-coach-answer')).toHaveDisplayValue('Sleep more');
    jest.spyOn(getDb(), 'insert').mockImplementationOnce(() => {
      throw new Error('disk');
    });
    await user.press(screen.getByTestId('health-coach-keep'));
    expect(await screen.findByTestId('health-coach-keep-error')).toBeOnTheScreen();
    expect(screen.getByTestId('health-coach-answer')).toHaveDisplayValue('Sleep more');
    await user.press(screen.getByTestId('health-coach-keep'));
    await waitFor(() => expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(false));
  });

  it('asks once for two quick taps', async () => {
    jest.mocked(readSecret).mockResolvedValue('key');
    jest.mocked(askCoach).mockResolvedValue('Rest');
    await renderHealth(<CoachScreen />);
    const ask = await screen.findByTestId('health-coach-ask');
    await act(async () => {
      for (let tap = 0; tap < 2; tap += 1) (ask.props as { onClick: (e: object) => void }).onClick({ stopPropagation: () => undefined }); // prettier-ignore
    });
    expect(await screen.findByText('Rest')).toBeOnTheScreen();
    expect(askCoach).toHaveBeenCalledTimes(1);
  });
});
