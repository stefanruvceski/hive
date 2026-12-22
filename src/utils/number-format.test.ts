import {
  getNumberFormat,
  groupDigits,
  joinNumber,
  setAppNumberFormat,
  subscribeNumberFormat,
  toFieldText,
} from './number-format';

afterEach(() => setAppNumberFormat('sr'));

describe('number format', () => {
  it('is Serbian until another is chosen', () => {
    expect(getNumberFormat()).toBe('sr');
    expect(joinNumber('1234567', '05')).toBe('1.234.567,05');
    expect(toFieldText('12.5')).toBe('12,5');
    setAppNumberFormat('en');
    expect(joinNumber('1234567', '05')).toBe('1,234,567.05');
    expect(toFieldText('12.5')).toBe('12.5');
  });

  it('groups only from four digits, and takes an explicit format', () => {
    expect(groupDigits('999')).toBe('999');
    expect(groupDigits('1000', 'en')).toBe('1,000');
    expect(joinNumber('12', '')).toBe('12');
  });

  it('tells listeners about a change only, until they leave', () => {
    const heard = jest.fn();
    const leave = subscribeNumberFormat(heard);
    setAppNumberFormat('sr');
    expect(heard).not.toHaveBeenCalled();
    setAppNumberFormat('en');
    expect(heard).toHaveBeenCalledTimes(1);
    leave();
    setAppNumberFormat('sr');
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
