import { renderHook } from '@testing-library/react-native';

import { useSplitHomeSummary } from './home-summary';
import { useSplitState } from './queries';

// The database boundary: Split's query hook (docs/agent-rules/09 §5).
jest.mock('./queries');

const me = { id: 'me', name: 'You', isMe: true, createdAt: '' };
const group = {
  id: 'g1',
  members: ['me', 'ana'],
  simplify: true,
  currency: 'RSD',
  archivedAt: null,
};
const expense = {
  groupId: 'g1',
  amount: 1000,
  rate: 1,
  method: 'equal',
  paidBy: { me: 1000 },
  values: {},
  items: [],
};

describe('useSplitHomeSummary', () => {
  it('is pending, then fails, while there is no data', async () => {
    jest.mocked(useSplitState).mockReturnValue({ isError: false } as never);
    expect((await renderHook(() => useSplitHomeSummary())).result.current).toEqual({
      status: 'pending',
    });
    jest.mocked(useSplitState).mockReturnValue({ isError: true } as never);
    expect((await renderHook(() => useSplitHomeSummary())).result.current).toEqual({
      status: 'error',
    });
  });

  it('sums my balance over the live groups', async () => {
    jest.mocked(useSplitState).mockReturnValue({
      data: { me, people: [me], groups: [group], expenses: [expense], payments: [] },
    } as never);
    const { result } = await renderHook(() => useSplitHomeSummary());
    expect(result.current).toMatchObject({
      status: 'success',
      summary: { headline: 'You are owed 5 RSD' },
    });
  });
});
