import { act, renderHook } from '@testing-library/react-native';

import { formatStoredDate, setAppDateFormat, useFormatDate } from './use-format-date';

describe('formatStoredDate', () => {
  it.each([
    ['eu', '2026-11-03', '03.11.2026'],
    ['iso', '2026-11-03', '2026-11-03'],
    ['us', '2026-11-03T14:05:00', '11/03/2026 14:05'],
    ['eu', '2026-02-31', '2026-02-31'],
    ['eu', 'soon', 'soon'],
  ] as const)('%s %s -> %s', (format, stored, expected) => {
    expect(formatStoredDate(format, stored)).toBe(expected);
  });
});

describe('useFormatDate', () => {
  afterEach(() => setAppDateFormat('eu'));

  it('follows the format chosen in Settings', async () => {
    const { result } = await renderHook(() => useFormatDate());
    expect(result.current('2026-11-03')).toBe('03.11.2026');
    await act(() => setAppDateFormat('iso'));
    expect(result.current('2026-11-03')).toBe('2026-11-03');
  });
});
