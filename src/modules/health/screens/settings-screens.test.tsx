// What the user sets up: services, targets, reminders, sections, the plan, the coach, the year.
import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';
import { Alert, Share } from 'react-native';

import { openTestDatabase } from '@/lib/db/testing';
import { readSecret, writeSecret } from '@/lib/secrets';

import { CoachScreen } from './coach';
import { ConnectionsScreen } from './connections';
import { GoalsScreen } from './goals';
import { PlanScreen } from './plan';
import { readTime } from './plan/components/plan-day-card';
import { RemindersScreen } from './reminders';
import { SectionsScreen } from './sections';
import { HealthSettingsScreen } from './settings';
import { renderHealth, storedHealth, storeSession } from './testing';
import { YearScreen } from './year';
import { askCoach, fetchCoachModels } from '../data/coach-client';
import { garminAccount, sendGarminCode, signInToGarmin } from '../data/garmin-client';
import { checkIntervalsKey } from '../data/intervals-client';
import { hasNoticePermission } from '../data/notice-notifications';
import { pickOldBackup } from '../data/old-backup-file';
import { ServiceError } from '../data/service-error';
import { exercise, session } from '../domain/test-data';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: jest.fn(() => ({})),
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => undefined),
  deactivateKeepAwake: jest.fn(async () => undefined),
}));
jest.mock('@/lib/secrets', () => ({
  readSecret: jest.fn(async () => null),
  writeSecret: jest.fn(async () => undefined),
}));
jest.mock('../data/garmin-client');
jest.mock('../data/intervals-client');
jest.mock('../data/garmin-personal');
jest.mock('../data/coach-client');
jest.mock('../data/health-connect');
jest.mock('../data/share-picture', () => ({
  pictureSize: { width: 1080, height: 1350 },
  sharePicture: jest.fn(async () => undefined),
}));
jest.mock('../data/notice-notifications');
jest.mock('../data/old-backup-file');
jest.mock('../figure/figure-view', () => ({ FigureView: () => null }));
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-22' }));

const user = userEvent.setup();
const data = storedHealth;

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
  jest.mocked(useLocalSearchParams).mockReturnValue({});
  jest.mocked(readSecret).mockResolvedValue(null);
  jest.mocked(garminAccount).mockResolvedValue(null);
  jest.mocked(hasNoticePermission).mockResolvedValue(true);
});

describe('HealthSettingsScreen', () => {
  it('keeps bells, rest and targets', async () => {
    await renderHealth(<HealthSettingsScreen />);
    await user.press(await screen.findByTestId('health-bells-32'));
    await user.press(screen.getByTestId('health-bells-6'));
    await user.press(screen.getByTestId('health-rest-seconds-more'));
    await user.press(screen.getByTestId('health-warmups'));
    await user.press(screen.getByTestId('health-target-sleep-more'));
    await user.type(screen.getByTestId('health-weight-goal'), '78,5');
    await user.press(screen.getByTestId('health-live'));
    await waitFor(async () => {
      const { prefs } = await data();
      expect(prefs).toMatchObject({
        bells: [6, 8, 12, 16, 20, 24, 28],
        restSeconds: 105,
        warmups: false,
        liveWorkout: false,
      });
      expect(prefs.targets).toMatchObject({ sleepHours: 8, weightGoalKg: 78.5 });
    });
  });

  it('imports the old app’s backup after asking', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    jest
      .mocked(pickOldBackup)
      .mockResolvedValue(JSON.stringify({ weights: [{ date: '2026-06-01', kg: 82 }] }));
    await renderHealth(<HealthSettingsScreen />);
    await user.press(await screen.findByTestId('health-import'));
    alert.mock.lastCall?.[2]?.[1]?.onPress?.();
    await waitFor(async () => expect((await data()).weights).toHaveLength(1));
  });
});

describe('ConnectionsScreen', () => {
  it('checks a key before keeping it', async () => {
    jest.mocked(checkIntervalsKey).mockRejectedValueOnce(new ServiceError('Refused.', true));
    await renderHealth(<ConnectionsScreen />);
    await user.press(await screen.findByTestId('health-key-intervals-edit'));
    await user.type(screen.getByTestId('health-key-intervals-field'), 'abc');
    await user.press(screen.getByTestId('health-key-intervals-save'));
    expect(await screen.findByTestId('health-key-intervals-error')).toHaveTextContent('Refused.');
    expect(writeSecret).not.toHaveBeenCalled();
    jest.mocked(checkIntervalsKey).mockResolvedValue('Me');
    await user.press(screen.getByTestId('health-key-intervals-save'));
    await waitFor(() => expect(writeSecret).toHaveBeenCalledWith('health.intervals', 'abc'));
  });

  it('signs in to Garmin with a code', async () => {
    jest.mocked(signInToGarmin).mockResolvedValue({ step: 'code', formToken: 'f' });
    jest.mocked(sendGarminCode).mockResolvedValue(undefined);
    await renderHealth(<ConnectionsScreen />);
    await user.press(await screen.findByTestId('health-garmin-in'));
    await user.type(screen.getByTestId('health-garmin-email'), 'me@example.com');
    await user.type(screen.getByTestId('health-garmin-password'), 'secret');
    expect(screen.getByTestId('health-garmin-password')).toHaveProp('secureTextEntry', true);
    await user.press(screen.getByTestId('health-garmin-submit'));
    await user.type(await screen.findByTestId('health-garmin-code'), '123456');
    await user.press(screen.getByTestId('health-garmin-continue'));
    await waitFor(() => expect(sendGarminCode).toHaveBeenCalledWith('me@example.com', '123456', 'f')); // prettier-ignore
  });

  it('disconnects, and offers the coach’s models', async () => {
    jest.mocked(readSecret).mockResolvedValue('key');
    jest.mocked(fetchCoachModels).mockResolvedValue([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]); // prettier-ignore
    await renderHealth(<ConnectionsScreen />);
    await user.press(await screen.findByTestId('health-model-b'));
    await waitFor(async () => expect((await data()).prefs.coachModel).toBe('b'));
    await user.press(screen.getByTestId('health-key-coach-remove'));
    await waitFor(() => expect(writeSecret).toHaveBeenCalledWith('health.coach', null));
  });
});

describe('when something fails', () => {
  it('the connections offer to try again', async () => {
    jest.mocked(garminAccount).mockRejectedValueOnce(new Error('keychain'));
    await renderHealth(<ConnectionsScreen />);
    await user.press(await screen.findByTestId('health-accounts-error-retry'));
    jest.mocked(garminAccount).mockResolvedValue('me@example.com');
    await waitFor(() => expect(screen.getByTestId('health-garmin')).toBeOnTheScreen());
  });
});

describe('GoalsScreen, RemindersScreen and SectionsScreen', () => {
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
