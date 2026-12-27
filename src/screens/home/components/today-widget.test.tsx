import { act, render, screen, within } from '@testing-library/react-native';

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

  const hidden = { includeHiddenElements: true };

  it('draws an amount as a figure with its unit beside it, under what it is', async () => {
    useHomeSummary.mockReturnValue({
      status: 'success',
      summary: {
        kind: 'message',
        caption: 'Private',
        headline: '84.300',
        body: '32.100 spent',
        footnote: 'RSD',
        label: 'Left this month',
      },
    });
    await render(widget(false));

    expect(screen.getByText('Private', hidden)).toBeOnTheScreen();
    const figure = within(screen.getByTestId('home-today-money-figure', hidden));
    expect(figure.getByText('84.300', hidden)).toBeOnTheScreen();
    expect(figure.getByText('RSD', hidden)).toBeOnTheScreen();
    expect(screen.getByTestId('home-today-money-detail', hidden)).toHaveTextContent('32.100 spent');
  });

  it('draws a time as a figure and a sentence as a title', async () => {
    const message = { kind: 'message' as const, body: '', label: 'l' };
    useHomeSummary.mockReturnValue({
      status: 'success',
      summary: { ...message, headline: '07:30', figure: true },
    });
    const view = await render(widget(false));
    expect(screen.getByTestId('home-today-money-figure', hidden)).toHaveTextContent('07:30');
    // A line with nothing to say is left out.
    expect(screen.queryByTestId('home-today-money-detail', hidden)).not.toBeOnTheScreen();

    useHomeSummary.mockReturnValue({
      status: 'success',
      summary: { ...message, headline: 'Nothing this month' },
    });
    await view.rerender(widget(false));
    expect(screen.queryByTestId('home-today-money-figure', hidden)).not.toBeOnTheScreen();
    expect(screen.getByText('Nothing this month', hidden)).toBeOnTheScreen();
  });

  it('breaks the last line between its facts, never inside one', async () => {
    useHomeSummary.mockReturnValue({
      status: 'success',
      summary: {
        kind: 'message',
        caption: 'Today · 06:00',
        headline: 'Shoulders, arms, core',
        body: 'Low recovery, 1 ring closed',
        label: 'l',
      },
    });
    await render(widget(false));

    expect(screen.getByTestId('home-today-money-detail', hidden)).toHaveTextContent(
      'Low\u00A0recovery, 1\u00A0ring\u00A0closed',
    );
  });

  it('names the list of what is still to do', async () => {
    useHomeSummary.mockReturnValue({
      status: 'success',
      summary: {
        kind: 'progress',
        done: 0,
        total: 2,
        label: '0 of 2 done today',
        upNext: [
          { id: 'a', icon: '🎯', name: 'Early start' },
          { id: 'b', icon: '📚', name: 'Read' },
        ],
      },
    });
    await render(widget(false));

    expect(screen.getByText('Up next', hidden)).toBeOnTheScreen();
    expect(screen.getByText('Early start', hidden)).toBeOnTheScreen();
    expect(screen.getByText('📚', hidden)).toBeOnTheScreen();
    expect(screen.getByText('0/2', hidden)).toBeOnTheScreen();
  });
});
