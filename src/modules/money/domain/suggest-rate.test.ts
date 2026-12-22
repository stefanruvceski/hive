import { chargedRate, pickRate, rateHistory, type RateRow, suggestRate } from './rates';

const row = (date: string, rate: number, source: RateRow['source'] = 'nbs'): RateRow => ({
  currency: 'EUR',
  date,
  rate,
  source,
});

describe('suggestRate', () => {
  it('prefers a rate typed for the day over the NBS one (F5)', () => {
    expect(suggestRate([row('2026-11-02', 118, 'manual')], 117.4, 'EUR', '2026-11-02')).toEqual({
      rate: 118,
      date: '2026-11-02',
      from: 'typed',
      stale: false,
    });
  });

  it('prefers the NBS rate over an earlier typed one', () => {
    expect(
      suggestRate([row('2026-11-01', 118, 'manual')], 117.4, 'EUR', '2026-11-02'),
    ).toMatchObject({ rate: 117.4, from: 'nbs' });
  });

  it('says which day an earlier rate is from, and that one over a week old is stale (D7)', () => {
    expect(suggestRate([row('2026-10-26', 117)], null, 'EUR', '2026-11-02')).toEqual({
      rate: 117,
      date: '2026-10-26',
      from: 'known',
      stale: false,
    });
    expect(suggestRate([row('2026-10-25', 117)], null, 'EUR', '2026-11-02')).toMatchObject({
      stale: true,
    });
  });

  it('has nothing when nothing is known', () => {
    expect(suggestRate([], null, 'EUR', '2026-11-02')).toBeNull();
  });
});

it('ignores rates older than asked for (D6)', () => {
  expect(pickRate([row('2024-01-01', 117)], 'EUR', '2026-11-02', '2026-10-26')).toBeNull();
});

it('works out the rate from what the bank charged (F5)', () => {
  expect(chargedRate(1000, 119050)).toBeCloseTo(119.05);
  expect(chargedRate(0, 119050)).toBeNull();
});

it('lists a currency from its newest day', () => {
  const rows = [
    row('2026-10-01', 1),
    row('2026-10-03', 3),
    { ...row('2026-10-02', 2), currency: 'USD' },
  ];
  expect(rateHistory(rows, 'EUR').map((r) => r.rate)).toEqual([3, 1]);
});
