import {
  encode,
  guess,
  problem,
  readable,
  scannedCard,
  spaced,
  trueFormat,
  validCheck,
} from './barcodes';
import { fromScanner } from './card-format';

// Ported from hive-poc wallet/.../domain/BarcodesTest.kt
describe('barcodes', () => {
  it('checks the GS1 check digit', () => {
    expect(validCheck('4006381333931')).toBe(true);
    expect(validCheck('4006381333932')).toBe(false);
    expect(validCheck('96385074')).toBe(true);
    expect(validCheck('036000291452')).toBe(true);
    expect(validCheck('12AB')).toBe(false);
  });

  it('guesses the type', () => {
    expect(guess('4006381333931')).toBe('EAN_13');
    expect(guess('96385074')).toBe('EAN_8');
    expect(guess('036000291452')).toBe('UPC_A');
    expect(guess('4006381333932')).toBe('CODE_128');
    expect(guess('AB-12345')).toBe('CODE_128');
  });

  it('draws barcodes', () => {
    // EAN-13 is 95 modules wide.
    const ean = encode('4006381333931', 'EAN_13');
    expect(ean).toEqual({ kind: 'bars', modules: expect.stringMatching(/^[01]{95}$/) });
    expect(encode('CARD-0042', 'CODE_128')).not.toBeNull();
    const qr = encode('https://example.com/card/42', 'QR_CODE');
    expect(qr).toEqual({ kind: 'grid', size: expect.any(Number), cells: expect.any(Array) });
    const grid = qr as { size: number; cells: boolean[] };
    expect(grid.cells).toHaveLength(grid.size * grid.size);
    expect(encode('12AB', 'EAN_13')).toBeNull();
  });

  it('cannot draw the types that need the large library', () => {
    expect(encode('12345678', 'PDF_417')).toBeNull();
    expect(problem('12345678', 'DATA_MATRIX')).toBe("This number can't be drawn as Data Matrix");
  });

  it('explains problems', () => {
    expect(problem('4006381333931', 'EAN_13')).toBeNull();
    expect(problem('4006381333932', 'EAN_13')).toBe("The last digit doesn't check out for EAN-13");
    expect(problem(' ', 'CODE_128')).toBe('Enter the card number');
    expect(problem('A-12 34', 'CODE_39')).toBeNull();
    expect(problem('123', 'ITF')).toBe('ITF needs an even number of digits');
    expect(problem('12AB', 'EAN_13')).toBe('EAN-13 needs 12 or 13 digits');
    expect(problem('123456789012', 'EAN_13')).toBeNull();
    expect(problem('Čaj', 'CODE_128')).toBe('Code 128 takes plain letters and digits only');
    expect(problem('A\tB', 'CODE_128')).toBe('Code 128 takes plain letters and digits only');
    expect(problem('A12345B', 'CODABAR')).toBeNull();
    expect(problem('12A345', 'CODABAR')).toBe(
      'Codabar takes digits and - $ : / . +, with A–D only at the start and end',
    );
  });

  it('maps scanner formats', () => {
    expect(fromScanner('ean13')).toBe('EAN_13');
    expect(fromScanner('qr')).toBe('QR_CODE');
    expect(fromScanner('nope')).toBeNull();
  });

  it('shows readable numbers only', () => {
    expect(readable('124321254')).toBe(true);
    expect(readable('4006 3812 3456')).toBe(true);
    expect(readable('AB-12345')).toBe(true);
    expect(readable('eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpZCI6IjEyMyJ9.x7Qz')).toBe(false);
    expect(readable('a8F3k2LmQp9xZ7wR')).toBe(false);
    expect(readable('1'.repeat(40))).toBe(false);
    expect(readable('  ')).toBe(false);
  });

  it('groups long numbers in fours', () => {
    expect(spaced('1234567890123', 'EAN_13')).toBe('1234 5678 9012 3');
    expect(spaced('1234', 'EAN_13')).toBe('1234');
    expect(spaced('1234 5678', 'CODE_128')).toBe('1234 5678');
    expect(spaced('https://example.com/card/42', 'QR_CODE')).toBe('https://example.com/card/42');
  });
});

describe('UPC-A scanned on an iPhone', () => {
  // iOS takes the leading 0 off and says "ean13" (A9).
  it('is read as UPC-A, not as a 12-digit EAN-13', () => {
    expect(scannedCard('ean13', '036000291452')).toEqual({
      number: '036000291452',
      format: 'UPC_A',
    });
    expect(scannedCard('ean13', '4006381333931')).toEqual({
      number: '4006381333931',
      format: 'EAN_13',
    });
    expect(scannedCard('nope', '1')).toBeNull();
  });

  it('draws the bars that were scanned for a card saved with the wrong type', () => {
    const format = trueFormat('036000291452', 'EAN_13');
    expect(encode('036000291452', format)).toEqual(encode('0036000291452', 'EAN_13'));
    expect(encode('036000291452', format)).not.toEqual(encode('036000291452', 'EAN_13'));
  });

  it('leaves every other number and type alone', () => {
    expect(trueFormat('123456789013', 'EAN_13')).toBe('EAN_13'); // no check digit typed
    expect(trueFormat('4006381333931', 'EAN_13')).toBe('EAN_13');
    expect(trueFormat('036000291452', 'CODE_128')).toBe('CODE_128');
  });
});

describe('UPC-E', () => {
  it('asks for the lengths it can draw', () => {
    expect(problem('1234567', 'UPC_E')).toBe('UPC-E needs 6 or 8 digits');
    expect(problem('123456', 'UPC_E')).toBeNull();
  });
});
