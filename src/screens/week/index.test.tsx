import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { unlock, useAppLock } from '@/hooks/use-app-lock';
import { useAppSettings } from '@/hooks/use-app-settings';
import { useHomeLayout } from '@/hooks/use-home-layout';
import { defaultAppSettings } from '@/utils/app-settings';
import type { WeekReport } from '@/utils/week-report';

import { YourWeek } from './index';

const mockHabits = jest.fn();
const mockMoney = jest.fn();
jest.mock('@/modules/registry', () => ({
  hiveModules: [
    { id: 'habits', title: 'Habits', weekReport: (...args: string[]) => mockHabits(...args) },
    {
      id: 'money',
      title: 'Money',
      lockable: true,
      weekReport: (...args: string[]) => mockMoney(...args),
    },
    { id: 'split', title: 'Split' },
  ],
}));
jest.mock('@/hooks/use-app-lock', () => ({ unlock: jest.fn(), useAppLock: jest.fn() }));
jest.mock('@/hooks/use-app-settings');
jest.mock('@/hooks/use-home-layout');
jest.mock('@/hooks/use-today', () => ({ useToday: () => '2026-12-23' }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useIsFocused: () => true,
}));

const report = (over: Partial<WeekReport> = {}): WeekReport => ({
  lines: [],
  splits: [],
  measures: [],
  ...over,
});
const settings = (lockedApps: string[]) =>
  jest
    .mocked(useAppSettings)
    .mockReturnValue({ data: { ...defaultAppSettings, lockedApps } } as never);

let client: QueryClient;
const renderWeek = async () => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 47, left: 0, right: 0, bottom: 34 },
        }}>
        <YourWeek />
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
};
afterEach(() => client.clear());

beforeEach(() => {
  jest.clearAllMocks();
  mockHabits.mockReturnValue(
    report({
      lines: [{ id: 'habits', label: 'Habits done', value: '30 of 40', before: '20 of 40' }],
    }),
  );
  mockMoney.mockReturnValue(
    report({ lines: [{ id: 'spent', label: 'Spent', value: '4.000 RSD' }] }),
  );
  settings([]);
  jest.mocked(useAppLock).mockReturnValue({ locked: false, covered: false });
  jest.mocked(useHomeLayout).mockReturnValue({ data: { groups: [], apps: [] } } as never);
});

describe('Your week', () => {
  it('shows what each app says, and goes back a week but never past this one', async () => {
    const user = await renderWeek();
    expect(await screen.findByTestId('week-habits-habits')).toHaveTextContent(
      'Habits done30 of 40Whole week before: 20 of 40',
    );
    expect(screen.getByTestId('week-money-spent')).toBeOnTheScreen();
    expect(screen.getByTestId('week-name')).toHaveTextContent('21–27 Dec');
    expect(screen.getByTestId('week-next')).toBeDisabled();

    await user.press(screen.getByTestId('week-previous'));
    expect(screen.getByTestId('week-name')).toHaveTextContent('14–20 Dec');
    await waitFor(() => expect(mockHabits).toHaveBeenLastCalledWith('2026-12-14', '2026-12-23'));
    expect(screen.getByTestId('week-next')).toBeEnabled();
    expect(await screen.findByText('Week before: 20 of 40')).toBeOnTheScreen();
  });

  it('sends money to Claude only when it is picked', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const user = await renderWeek();
    await user.type(await screen.findByTestId('week-note'), 'Umoran sam');
    await user.press(screen.getByTestId('week-send'));
    const sent = () => (share.mock.lastCall?.[0] as { message: string }).message;
    expect(sent()).toContain('Habits done: 30 of 40 (week before: 20 of 40)');
    expect(sent()).toContain('WEEK 21–27 Dec (not over yet)');
    expect(sent()).toContain('Umoran sam');
    expect(sent()).not.toContain('4.000');

    await user.press(screen.getByTestId('week-send-money'));
    await user.press(screen.getByTestId('week-send'));
    expect(sent()).toContain('Spent: 4.000 RSD');
  });

  it('keeps the note and what is left out while other weeks are looked at', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const user = await renderWeek();
    await user.type(await screen.findByTestId('week-note'), 'Umoran sam');
    await user.press(screen.getByTestId('week-send-money'));
    await user.press(screen.getByTestId('week-send-habits'));

    await user.press(screen.getByTestId('week-previous'));
    expect(await screen.findByTestId('week-note')).toHaveDisplayValue('');
    await user.press(screen.getByTestId('week-send'));
    expect((share.mock.lastCall?.[0] as { message: string }).message).not.toContain('Habits done');

    await user.press(screen.getByTestId('week-next'));
    expect(await screen.findByTestId('week-note')).toHaveDisplayValue('Umoran sam');
  });

  it('does not read a locked app until it is unlocked', async () => {
    settings(['money']);
    jest.mocked(useAppLock).mockReturnValue({ locked: true, covered: false });
    const user = await renderWeek();
    await screen.findByTestId('week-habits-habits');
    expect(mockMoney).not.toHaveBeenCalled();
    await user.press(screen.getByTestId('week-unlock'));
    expect(unlock).toHaveBeenCalledWith('See Money in your week');
  });

  it('reads nothing before it knows what is locked', async () => {
    jest.mocked(useAppSettings).mockReturnValue({ data: undefined } as never);
    await renderWeek();
    expect(screen.getByTestId('week-loading')).toBeOnTheScreen();
    expect(mockMoney).not.toHaveBeenCalled();
  });

  it('says when a week is empty, and offers to try again when it cannot be read', async () => {
    mockHabits.mockReturnValue(report());
    mockMoney.mockReturnValue(report());
    const user = await renderWeek();
    expect(await screen.findByTestId('week-empty')).toBeOnTheScreen();

    mockHabits.mockImplementation(() => {
      throw new Error('disk');
    });
    await user.press(screen.getByTestId('week-previous'));
    expect(await screen.findByTestId('week-error')).toBeOnTheScreen();
    expect(screen.queryByTestId('week-empty')).not.toBeOnTheScreen();
  });

  it('shows what goes together between two apps', async () => {
    const days = Array.from({ length: 20 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
    mockHabits.mockReturnValue(
      report({
        splits: [
          {
            id: 'good-mood',
            when: 'On good days',
            days: new Set(days.slice(0, 10)),
            known: new Set(days),
          },
        ],
      }),
    );
    mockMoney.mockReturnValue(
      report({
        lines: [{ id: 'spent', label: 'Spent', value: '4.000 RSD' }],
        measures: [
          {
            id: 'spent',
            what: 'spent a day',
            format: (value) => `${value} RSD`,
            values: new Map(days.map((day, i) => [day, i < 10 ? 100 : 900])),
          },
        ],
      }),
    );
    await renderWeek();
    expect(await screen.findByTestId('week-pattern-good-mood-spent')).toHaveTextContent(
      'On good days: 100 RSD spent a day. Otherwise 900 RSD.',
    );
  });
});
