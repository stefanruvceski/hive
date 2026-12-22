import {
  allocate,
  amountError,
  currencies,
  formatExact,
  formatMinor,
  formatNumber,
  formatPrinted,
  formatWhole,
  minorToField,
  minorToText,
  normalizeDecimal,
  numberToField,
  parseAmount,
  parseRate,
  toRsdMinor,
  tryRsdMinor,
} from './amount';
import { setAppNumberFormat } from './number-format';

afterEach(() => setAppNumberFormat('sr'));

describe('parseAmount', () => {
  it('reads whole and decimal amounts, with a comma or a dot', () => {
    expect(parseAmount('12')).toBe(1200);
    expect(parseAmount('12.5')).toBe(1250);
    expect(parseAmount('12,05')).toBe(1205);
    expect(parseAmount(' 0,99 ')).toBe(99);
  });

  it('refuses zero, negatives, too many decimals and junk', () => {
    for (const text of ['0', '0.00', '-5', '1.234', '', 'abc', '1,2,3', '1e5']) {
      expect(parseAmount(text)).toBeNull();
    }
  });

  it('reads Serbian thousands and spaces', () => {
    expect(parseAmount('1.234,56')).toBe(123456);
    expect(parseAmount('1.234.567')).toBe(123456700);
    expect(parseAmount('1\u00A0234,5')).toBe(123450);
    expect(parseRate('117,25')).toBe(117.25);
  });

  it('refuses an amount beyond the limit', () => {
    expect(parseAmount('9999999999999')).toBeNull();
  });
});

describe('normalizeDecimal', () => {
  it.each([
    ['12,5', '12.5'],
    ['1.234,56', '1234.56'],
    ['−3,20', '-3.20'],
    ['1.234', '1.234'],
    ['1,2,3', '1,2,3'],
    [' 1 000 ', '1000'],
  ])('%s -> %s', (text, expected) => {
    expect(normalizeDecimal(text)).toBe(expected);
  });
});

describe('currencies', () => {
  it('offers the base currency first and no BAM', () => {
    expect(currencies[0]).toBe('RSD');
    expect(currencies).not.toContain('BAM');
  });
});

describe('formatMinor', () => {
  beforeEach(() => setAppNumberFormat('en'));

  it('groups thousands and shows the currency', () => {
    expect(formatMinor(123450, 'EUR')).toBe('1,234.50 EUR');
    expect(formatMinor(5)).toBe('0 RSD');
    expect(formatMinor(123450)).toBe('1,235 RSD');
    expect(formatMinor(-100000)).toBe('−1,000 RSD');
    expect(formatWhole(-100000)).toBe('−1,000');
    expect(minorToText(1250)).toBe('12.50');
  });
});

describe('parseRate and toRsdMinor', () => {
  it('reads positive rates', () => {
    expect(parseRate('117,2')).toBe(117.2);
    expect(parseRate('117.1234')).toBe(117.1234);
    expect(parseRate('0')).toBeNull();
    expect(parseRate('-1')).toBeNull();
    expect(parseRate('1.1234567')).toBeNull();
  });

  it('converts to RSD, rounded to the nearest para', () => {
    expect(toRsdMinor(1000, 117.2)).toBe(117200);
    expect(toRsdMinor(333, 117.1234)).toBe(39002);
    expect(toRsdMinor(1000, 1)).toBe(1000);
  });
});

describe('allocate', () => {
  it('always adds up to the total', () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(1000, [333, 333, 334]).reduce((a, b) => a + b, 0)).toBe(1000);
  });

  it('gives nothing when there is nothing to weigh', () => {
    expect(allocate(100, [0, 0])).toEqual([0, 0]);
    expect(allocate(100, [])).toEqual([]);
  });

  it('keeps the sign of a negative total', () => {
    expect(allocate(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
  });
});

describe('formatExact', () => {
  beforeEach(() => setAppNumberFormat('en'));

  it('keeps the para of a dinar amount that has them', () => {
    expect(formatExact(300061)).toBe('3,000.61 RSD');
    expect(formatExact(-17998)).toBe('−179.98 RSD');
  });

  it('is formatMinor for whole dinars and other currencies', () => {
    expect(formatExact(300000)).toBe('3,000 RSD');
    expect(formatExact(123450, 'EUR')).toBe('1,234.50 EUR');
  });
});

describe('toRsdMinor at the limits', () => {
  it('refuses a result too large to be exact, and a rate that is not a number', () => {
    expect(() => toRsdMinor(100_000_000_000_000, 999_999)).toThrow(RangeError);
    expect(() => toRsdMinor(100, Number.NaN)).toThrow(RangeError);
  });

  it('tryRsdMinor gives null there instead, for text shown while typing', () => {
    expect(tryRsdMinor(100_000_000_000_000, 999_999)).toBeNull();
    expect(tryRsdMinor(1000, 117.2)).toBe(117200);
  });
});

describe('the Serbian number format, the default', () => {
  it('writes amounts with dot thousands and a decimal comma', () => {
    expect(formatMinor(123450, 'EUR')).toBe('1.234,50 EUR');
    expect(formatMinor(-123450)).toBe('−1.235 RSD');
    expect(formatExact(300061)).toBe('3.000,61 RSD');
    expect(formatWhole(123456700)).toBe('1.234.567');
    expect(formatPrinted(-17998)).toBe('-179,98');
    expect(formatNumber(1234.5)).toBe('1.234,5');
    expect(formatNumber(117.2, 4)).toBe('117,2');
    expect(formatNumber(-0.001)).toBe('0');
  });

  it('fills fields without thousands or empty decimals, and files with plain numbers', () => {
    expect(minorToField(1250)).toBe('12,50');
    expect(minorToField(120000)).toBe('1200');
    expect(numberToField(117.25)).toBe('117,25');
    expect(minorToText(1250)).toBe('12.50');
    setAppNumberFormat('en');
    expect(minorToField(1250)).toBe('12.50');
    expect(formatPrinted(837998)).toBe('8,379.98');
  });

  it('reads back whatever either format writes', () => {
    for (const format of ['sr', 'en'] as const) {
      setAppNumberFormat(format);
      expect(parseAmount(formatPrinted(123456789))).toBe(123456789);
      expect(parseAmount(minorToField(123456))).toBe(123456);
      expect(parseRate(numberToField(117.2045))).toBe(117.2045);
    }
  });
});

describe('amountError', () => {
  it('asks about a thousand typed with a separator instead of guessing', () => {
    expect(amountError('1.234')).toContain('Did you mean 1234?');
    expect(amountError('12,500')).toContain('Did you mean 12500?');
  });

  it('names an amount past the limit, and asks for an amount otherwise', () => {
    expect(amountError('9999999999')).toBe('That amount is too large.');
    expect(amountError('')).toBe('Enter an amount greater than zero.');
    expect(amountError('0')).toBe('Enter an amount greater than zero.');
  });
});
