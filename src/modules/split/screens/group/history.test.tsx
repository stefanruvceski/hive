import { render, screen, userEvent } from '@testing-library/react-native';
import { Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SplitGroup } from './index';
import { useArchiveGroup, useSetSimplify, useSplitState } from '../../data/queries';
import { expense, group, loaded, metrics, mutation, payment, state } from '../test-data';

jest.mock('../../data/queries');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

const archive = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useSetSimplify).mockReturnValue(mutation());
  jest.mocked(useArchiveGroup).mockReturnValue(mutation(archive));
});

const show = (data: ReturnType<typeof state>) => {
  jest.mocked(useSplitState).mockReturnValue(loaded(data));
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SplitGroup id="g1" />
    </SafeAreaProvider>,
  );
};

const many = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    expense(`e${i}`, {
      title: `Thing ${i}`,
      date: `2026-${String(12 - (i % 12)).padStart(2, '0')}-10`,
    }),
  );

describe('SplitGroup, the history', () => {
  it('draws only the first rows of a long history', async () => {
    await show(state({ expenses: many(300) }));
    expect(screen.getAllByTestId(/^split-expense-e\d+$/).length).toBeLessThan(60);
  });

  it('puts payments among the expenses by date', async () => {
    await show(
      state({
        expenses: [expense('new', { date: '2026-12-15' }), expense('old', { date: '2026-12-01' })],
        payments: [payment('mid', { date: '2026-12-10' })],
      }),
    );
    const ids = screen
      .getAllByTestId(/^split-(expense|payment)-(new|old|mid)$/)
      .map((row) => String(row.props.testID));
    expect(ids).toEqual(['split-expense-new', 'split-payment-mid', 'split-expense-old']);
  });

  it('finds an entry by name', async () => {
    await show(state({ expenses: [...many(11), expense('taxi', { title: 'Taxi' })] }));
    const user = userEvent.setup();
    await user.type(screen.getByTestId('split-group-search'), 'tax');
    expect(screen.getByTestId('split-expense-taxi')).toBeOnTheScreen();
    expect(screen.queryByTestId('split-expense-e0')).not.toBeOnTheScreen();
    await user.type(screen.getByTestId('split-group-search'), 'zzz');
    expect(screen.getByTestId('split-group-search-empty')).toBeOnTheScreen();
  });

  it('adds up what the group spent and my part of it', async () => {
    await show(state({ expenses: [expense('e1'), expense('e2', { values: { ana: 1 } })] }));
    expect(screen.getByTestId('split-group-total')).toHaveTextContent(/2.000 RSD/);
    expect(screen.getByTestId('split-group-mine')).toHaveTextContent(/500 RSD/);
  });

  it('does not say "not involved" when I paid only for myself', async () => {
    await show(state({ expenses: [expense('e1', { values: { me: 1 } })] }));
    expect(screen.getByTestId('split-expense-e1')).toHaveTextContent(/your own part/);
    expect(screen.getByTestId('split-expense-e1')).not.toHaveTextContent(/not involved/);
  });

  it('shares the balance as text, with me written as someone else reads it', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await show(state({ expenses: [expense('e1')] }));
    await userEvent.setup().press(screen.getByTestId('split-group-share'));
    const text = share.mock.calls[0]?.[0] as { message: string };
    expect(text.message).toContain('500 RSD');
    expect(text.message).toContain('Ana');
    expect(text.message).not.toMatch(/\bYou\b(?! &)/);
  });
});

describe('SplitGroup, archived', () => {
  it('takes no new expense and can be unarchived here', async () => {
    await show(state({ groups: [group('g1', { archivedAt: '2026-12-01' })] }));
    expect(screen.queryByTestId('split-group-add')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('split-group-empty-add')).not.toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId('split-group-unarchive'));
    expect(archive).toHaveBeenCalledWith({ id: 'g1', archived: false }, expect.anything());
  });
});
