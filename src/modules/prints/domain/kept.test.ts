import { keptUntil, overdue } from './kept';

const now = Date.parse('2026-12-28T12:00:00.000Z');

it('lets a picture go after 30 days, or with its print', () => {
  const jobs = [
    { id: 'new', createdAt: '2026-12-28T11:00:00.000Z' },
    { id: 'last-day', createdAt: '2026-11-28T12:00:00.001Z' },
    { id: 'old', createdAt: '2026-11-28T12:00:00.000Z' },
    { id: 'without-picture', createdAt: '2026-01-01T12:00:00.000Z' },
  ];

  expect(overdue(['new', 'last-day', 'old', 'deleted'], jobs, now)).toEqual(['old', 'deleted']);
  expect(new Date(keptUntil('2026-12-28T11:00:00.000Z')).toISOString()).toBe(
    '2027-01-27T11:00:00.000Z',
  );
});

it('lets a picture go when nobody can tell how old it is', () => {
  expect(overdue(['broken'], [{ id: 'broken', createdAt: 'yesterday' }], now)).toEqual(['broken']);
});
