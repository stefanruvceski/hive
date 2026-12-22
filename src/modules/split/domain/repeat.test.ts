import { dueDays, nextDay, throughAfterSave } from './repeat';

describe('dueDays', () => {
  it('lists the days after the expense up to today, never its own day', () => {
    const rent = { date: '2026-10-01', repeat: 'monthly' as const, through: null };
    expect(dueDays(rent, '2026-12-22')).toEqual(['2026-11-01', '2026-12-01']);
    expect(dueDays(rent, '2026-10-31')).toEqual([]);
  });

  it('skips what was handled already, so a deleted copy never comes back', () => {
    const rent = { date: '2026-10-01', repeat: 'monthly' as const, through: '2026-11-15' };
    expect(dueDays(rent, '2026-12-22')).toEqual(['2026-12-01']);
    expect(dueDays({ ...rent, through: '2026-12-22' }, '2026-12-22')).toEqual([]);
  });

  it('steps by week and by two weeks over a month end', () => {
    expect(dueDays({ date: '2026-11-24', repeat: 'weekly', through: null }, '2026-12-08')).toEqual([
      '2026-12-01',
      '2026-12-08',
    ]);
    expect(
      dueDays({ date: '2026-11-24', repeat: 'fortnightly', through: null }, '2026-12-22'),
    ).toEqual(['2026-12-08', '2026-12-22']);
  });

  it('keeps the 31st through shorter months, and Feb 29 through common years', () => {
    expect(dueDays({ date: '2026-12-31', repeat: 'monthly', through: null }, '2027-03-31')).toEqual(
      ['2027-01-31', '2027-02-28', '2027-03-31'],
    );
    expect(dueDays({ date: '2028-02-29', repeat: 'yearly', through: null }, '2032-03-01')).toEqual([
      '2029-02-28',
      '2030-02-28',
      '2031-02-28',
      '2032-02-29',
    ]);
  });

  it('waits for an expense dated in the future', () => {
    expect(
      dueDays({ date: '2027-02-01', repeat: 'monthly', through: '2026-12-22' }, '2027-02-20'),
    ).toEqual([]);
  });
});

describe('nextDay', () => {
  it('is the first day not handled yet', () => {
    expect(nextDay({ date: '2026-12-01', repeat: 'monthly', through: null })).toBe('2027-01-01');
    expect(nextDay({ date: '2026-01-05', repeat: 'weekly', through: '2026-12-22' })).toBe(
      '2026-12-28',
    );
  });
});

describe('throughAfterSave', () => {
  it('starts from today when repeating is turned on or changed, and stays put otherwise', () => {
    const today = '2026-12-22';
    expect(throughAfterSave(null, 'monthly', today)).toBe(today);
    expect(throughAfterSave({ repeat: null, through: null }, 'monthly', today)).toBe(today);
    expect(throughAfterSave({ repeat: 'weekly', through: '2026-12-01' }, 'monthly', today)).toBe(
      today,
    );
    expect(throughAfterSave({ repeat: 'monthly', through: '2026-12-01' }, 'monthly', today)).toBe(
      '2026-12-01',
    );
    expect(throughAfterSave({ repeat: 'monthly', through: '2026-12-01' }, null, today)).toBeNull();
  });
});
