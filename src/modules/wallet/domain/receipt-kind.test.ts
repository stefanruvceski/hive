import { countsAsSpending, kindLabel, kindOfInvoiceType, printedKind } from './receipt-kind';

describe('receipt kind', () => {
  it('reads the header line in either script', () => {
    expect(printedKind('ПИБ: 1\n----------- ПРОМЕТ ПРОДАЈА -------------\nАртикли')).toBe('normal');
    expect(printedKind('---------- ПРЕДРАЧУН ПРОДАЈА ----------')).toBe('proforma');
    expect(printedKind('-----------КОПИЈА РЕФУНДАЦИЈА----------')).toBe('copy');
    expect(printedKind('------------ OBUKA PRODAJA ------------')).toBe('training');
    expect(printedKind('------------ Avans prodaja ------------')).toBe('advance');
  });

  it('does not take an item or a free text for the kind', () => {
    expect(printedKind('OBUKA PRODAJA VOZILA (Ђ)\nКОПИЈА КЉУЧА')).toBeNull();
    expect(printedKind('')).toBeNull();
  });

  it('reads the invoice type of the JSON answer by number and by name', () => {
    expect([0, 1, 2, 3, 4].map(kindOfInvoiceType)).toEqual([
      'normal',
      'proforma',
      'copy',
      'training',
      'advance',
    ]);
    expect(kindOfInvoiceType('ProForma')).toBe('proforma');
    expect(kindOfInvoiceType('2')).toBe('copy');
    expect(kindOfInvoiceType(9)).toBeNull();
    expect(kindOfInvoiceType(undefined)).toBeNull();
  });

  it('counts only what was really paid', () => {
    expect(countsAsSpending('normal')).toBe(true);
    expect(countsAsSpending('advance')).toBe(true);
    for (const kind of ['proforma', 'copy', 'training'] as const) {
      expect(countsAsSpending(kind)).toBe(false);
      expect(kindLabel(kind)).not.toBeNull();
    }
    expect(kindLabel('normal')).toBeNull();
  });
});
