import { deletedWeightKey, isDeletedWeight } from './deleted-weight';

describe('isDeletedWeight', () => {
  const deleted = [deletedWeightKey('2026-12-20', 82.4)];

  it('knows the weigh-in again, also rounded by another service', () => {
    expect(isDeletedWeight({ date: '2026-12-20', kg: 82.4 }, deleted)).toBe(true);
    expect(isDeletedWeight({ date: '2026-12-20', kg: 82.35 }, deleted)).toBe(true);
  });

  it('lets a new weigh-in of that day and other days through', () => {
    expect(isDeletedWeight({ date: '2026-12-20', kg: 81.9 }, deleted)).toBe(false);
    expect(isDeletedWeight({ date: '2026-12-21', kg: 82.4 }, deleted)).toBe(false);
  });
});
