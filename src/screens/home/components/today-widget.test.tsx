import { act, render, screen } from '@testing-library/react-native';

import type { HomeSummaryResult } from '@/utils/home-summary';

import { type TodayModule, TodayWidget } from './today-widget';

const useHomeSummary = jest.fn<HomeSummaryResult, []>();
const money: TodayModule = {
  id: 'money',
  title: 'Money',
  description: 'Money',
  icon: { ios: 'star', android: 'star', web: 'star' },
  tint: 'money',
  group: 'money',
  href: '/money',
  useHomeSummary,
};
const widget = (locked: boolean) => (
  <TodayWidget module={money} width={169} locked={locked} onOpen={jest.fn()} />
);

beforeEach(() => jest.clearAllMocks());

describe('TodayWidget', () => {
  it('says a locked app is locked and does not even read its numbers', async () => {
    await render(widget(true));

    expect(screen.getByRole('button', { name: 'Money: locked' })).toBeOnTheScreen();
    expect(screen.getByText('Locked', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(useHomeSummary).not.toHaveBeenCalled();
  });

  it('shows a spinner only when the summary takes a while', async () => {
    jest.useFakeTimers();
    useHomeSummary.mockReturnValue({ status: 'pending' });
    await render(widget(false));
    const spinner = () =>
      screen.queryByTestId('home-today-money-loading', { includeHiddenElements: true });
    expect(spinner()).not.toBeOnTheScreen();

    await act(() => jest.advanceTimersByTime(200));
    expect(spinner()).toBeOnTheScreen();
    jest.useRealTimers();
  });
});
