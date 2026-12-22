import { renderHook } from '@testing-library/react-native';

import { useSplitHomeSummary } from './home-summary';
import { useSplitTotals } from './queries';
import { myTotals } from '../domain/overview';

// The database boundary: Split's query hook (docs/agent-rules/09 §5). What it reads from SQLite is
// tested in totals.test.tsx.
jest.mock('./queries');

const group = { id: 'g1', members: ['me', 'ana'], simplify: true, currency: 'RSD' };
const expense = {
  groupId: 'g1',
  amount: 1000,
  rate: 1,
  method: 'equal' as const,
  paidBy: { me: 1000 },
  values: {},
  items: [],
};

describe('useSplitHomeSummary', () => {
  it('is pending, then fails, while there is no data', async () => {
    jest.mocked(useSplitTotals).mockReturnValue({ isError: false } as never);
    expect((await renderHook(() => useSplitHomeSummary())).result.current).toEqual({
      status: 'pending',
    });
    jest.mocked(useSplitTotals).mockReturnValue({ isError: true } as never);
    expect((await renderHook(() => useSplitHomeSummary())).result.current).toEqual({
      status: 'error',
    });
  });

  it('sums my balance over the live groups', async () => {
    jest.mocked(useSplitTotals).mockReturnValue({
      data: { totals: myTotals([group], [expense], [], 'me'), groups: 1 },
    } as never);
    const { result } = await renderHook(() => useSplitHomeSummary());
    expect(result.current).toMatchObject({
      status: 'success',
      summary: { headline: 'You are owed 5 RSD' },
    });
  });
});
