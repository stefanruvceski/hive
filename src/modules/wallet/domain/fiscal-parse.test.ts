import {
  buyerTinIn,
  journalItems,
  printedTime,
  cleanItemName,
  companyTin,
  emptyReceipt,
  latin,
  number,
  parseHtml,
  parseJournal,
  parseReceipt,
  receiptKey,
  unitLabel,
  verificationUrl,
} from './fiscal-parse';

// Ported from hive-poc wallet/.../domain/FiscalParseTest.kt
const base = emptyReceipt;

const fuelJournal = `============ ФИСКАЛНИ РАЧУН ============
ПИБ:                           104052135
Предузеће:              NIS a.d. Novi Sad
Место продаје:          1234 - BS BEOGRAD 5
Адреса:                 Булевар ослобођења 12
Општина:                          Врачар
Касир:                             Петар
ЕСИР број:                       101/2.0
----------- ПРОМЕТ ПРОДАЈА -------------
Артикли
========================================
Назив   Цена         Кол.         Укупно
EVRO DIZEL /L (Ђ)
     205,00     40,000        8.200,00
8600043004223/Вода Росa 1,5л/КОМ (Ђ)
      89,99          2          179,98
----------------------------------------
Укупан износ:                   8.379,98
Платна картица:                 8.379,98
========================================
Ознака       Име      Стопа        Порез
Ђ           О-ПДВ   20,00%      1.396,66
----------------------------------------
Укупан износ пореза:            1.396,66
========================================
ПФР време:          25.10.2026. 14:03:11
ПФР број рачуна: AB12CD34-AB12CD34-5678
Бројач рачуна:             5678/5700ПП
========================================
======== КРАЈ ФИСКАЛНОГ РАЧУНА =========`;

describe('fiscal receipts', () => {
  it('finds the link in scanned text', () => {
    expect(verificationUrl('http://SUF.PURS.GOV.RS/v/?vl=A1b%2B==')).toBe(
      'https://suf.purs.gov.rs/v/?vl=A1b%2B==',
    );
    expect(verificationUrl('Račun: suf.purs.gov.rs/v/?vl=X')).toBe(
      'https://suf.purs.gov.rs/v/?vl=X',
    );
    expect(verificationUrl('https://example.com/v/?vl=X')).toBeNull();
    expect(receiptKey('https://suf.purs.gov.rs/v/?vl=A1b%2B==')).toBe('A1b+==');
  });

  it('reads Serbian numbers', () => {
    expect(number('8.200,00')).toBeCloseTo(8200);
    expect(number('40,000')).toBeCloseTo(40);
    expect(number('2')).toBeCloseTo(2);
    expect(number('-179,98')).toBeCloseTo(-179.98);
    expect(number('abc')).toBeNull();
    expect(number('8.200')).toBe(8200);
    expect(number('1.234.567')).toBe(1234567);
    expect(number('1\u00A0234,50')).toBeCloseTo(1234.5);
    expect(number('2.5')).toBe(2.5);
  });

  it('reads the printed receipt', () => {
    const r = parseJournal(base, fuelJournal);
    expect(r.company).toBe('NIS a.d. Novi Sad');
    expect(r.shop).toBe('1234 - BS BEOGRAD 5');
    expect(r.address).toBe('Bulevar oslobođenja 12');
    expect(r.city).toBe('Vračar');
    expect(r.tin).toBe('104052135');
    expect(r.total).toBeCloseTo(8379.98);
    expect(r.time).toBe('2026-10-25T14:03:11');
    expect(r.invoiceNumber).toBe('AB12CD34-AB12CD34-5678');
    expect(r.payment).toBe('Card');
    expect(r.items).toHaveLength(2);
    const fuel = r.items[0];
    expect(fuel).toEqual({
      name: 'EVRO DIZEL',
      unit: 'L',
      vat: 'Ђ',
      quantity: 40,
      unitPrice: 205,
      total: 8200,
    });
    expect(r.items[1]).toMatchObject({ name: 'Voda Rosa 1,5l', unit: 'KOM', quantity: 2 });
  });

  it('reads the JSON answer', () => {
    const json = JSON.stringify({
      isValid: true,
      invoiceRequest: {
        taxId: '104052135',
        businessName: 'NIS a.d. Novi Sad',
        locationName: 'BS Beograd 5',
        address: 'Bulevar 12',
        district: 'Vračar',
        transactionType: 0,
        payments: [{ amount: 8379.98, paymentType: 2 }],
      },
      invoiceResult: {
        sdcTime: '2026-10-25T12:03:11.93Z',
        invoiceNumber: 'AB12CD34-AB12CD34-5678',
        totalAmount: 8379.98,
      },
      journal: fuelJournal,
    });
    const r = parseReceipt(base, json);
    expect(r?.status).toBe('ok');
    expect(r?.shop).toBe('BS Beograd 5');
    expect(r?.total).toBeCloseTo(8379.98);
    // UTC from the tax office, shown in Belgrade time (CET/CEST).
    expect(r?.time).toBe('2026-10-25T13:03:11');
    expect(r?.payment).toBe('Card');
    expect(r?.items).toHaveLength(2);
  });

  it('fails a receipt the tax office does not know', () => {
    const r = parseReceipt(base, '{"isValid":false,"invoiceRequest":{}}');
    expect(r?.status).toBe('failed');
    expect(r?.error).toMatch(/doesn't know/);
  });

  it('makes a refund negative', () => {
    const r = parseJournal(base, fuelJournal.replace('ПРОМЕТ ПРОДАЈА', 'ПРОМЕТ РЕФУНДАЦИЈА'));
    expect(r.refund).toBe(true);
    expect(r.total).toBeCloseTo(-8379.98);
  });

  it('reads the HTML page', () => {
    const html = `<span id="shopFullNameLabel">MAXI &amp; CO</span><span id="tinLabel">100000001</span>
<span id="totalAmountLabel">1.234,50</span><span id="sdcDateTimeLabel">03.01.2026. 09:05:07</span>
<span id="invoiceNumberLabel">X-Y-1</span><pre style="x">ПИБ: 100000001
Укупан износ:  1.234,50</pre>`;
    const r = parseReceipt(base, html);
    expect(r?.company).toBe('MAXI & CO');
    expect(r?.total).toBeCloseTo(1234.5);
    expect(r?.time).toBe('2026-01-03T09:05:07');
    expect(r?.invoiceNumber).toBe('X-Y-1');
    expect(parseHtml(base, '<html>Not found</html>')).toBeNull();
    expect(parseReceipt(base, '<html>Not found</html>')).toBeNull();
  });

  it('turns Cyrillic into Latin', () => {
    expect(latin('ЉУБАВ Његош Ђурђевдан Џемпер')).toBe('LJUBAV Njegoš Đurđevdan Džemper');
    expect(latin('  ')).toBeNull();
    expect(latin('Љубљана')).toBe('Ljubljana');
  });

  it('knows who a receipt was issued to', () => {
    expect(companyTin('10:104052135')).toBe('104052135');
    expect(companyTin('12:104052135')).toBe('104052135');
    expect(companyTin('11:0101990710123')).toBeNull();
    expect(buyerTinIn('x\nИД купца: 10:104052135\ny')).toBe('104052135');
    const company = parseJournal(base, `ИД купца:  10:104052135\n${fuelJournal}`);
    expect(company.buyerTin).toBe('104052135');
  });

  it('keeps an owner chosen by hand when the receipt is read again', () => {
    const mine = { ...base, ownerManual: true, buyerTin: null };
    const r = parseJournal(mine, `ИД купца:  10:104052135\n${fuelJournal}`);
    expect(r.buyerTin).toBeNull();
    const other = { ...base, ownerManual: true, buyerTin: '100000001' };
    expect(parseJournal(other, fuelJournal).buyerTin).toBe('100000001');
  });
});

describe('item names and units', () => {
  it('drops the product code printed after the name', () => {
    expect(cleanItemName('EVRO PREMIJUM BMB-95,2710124500')).toBe('EVRO PREMIJUM BMB-95');
    expect(cleanItemName('Voda Rosa 1,5l')).toBe('Voda Rosa 1,5l');
    expect(cleanItemName('Hleb 500g, 12')).toBe('Hleb 500g, 12');
    expect(cleanItemName(',2710124500')).toBe(',2710124500');
  });

  it('writes litres as L', () => {
    expect(unitLabel('LIT')).toBe('L');
    expect(unitLabel('ltr')).toBe('L');
    expect(unitLabel('KOM')).toBe('KOM');
    expect(unitLabel(null)).toBeNull();
  });

  it('reads a printed time only when it is a real date and time', () => {
    expect(printedTime('03.01.2023. 11:15:33')).toBe('2023-01-03T11:15:33');
    expect(printedTime('31.02.2023. 11:15:33')).toBeNull();
    expect(printedTime('03.13.2023. 11:15:33')).toBeNull();
    expect(printedTime('03.01.2023. 25:15:33')).toBeNull();
  });

  it('stops the items at the totals when no dashed line comes first', () => {
    const items = journalItems([
      'Назив   Цена         Кол.         Укупно',
      'HLEB (Ђ)',
      '     89,99          2          179,98',
      'Укупан износ:                   179,98',
      '     1,00          1          1,00',
    ]);
    expect(items.map((i) => i.name)).toEqual(['HLEB']);
  });

  it('keeps the receipt id when another parameter ends in "vl"', () => {
    expect(receiptKey('https://suf.purs.gov.rs/v/?xvl=no&vl=YES')).toBe('YES');
    expect(verificationUrl('xsuf.purs.gov.rs/v/?vl=X')).toBeNull();
  });
});

describe('verificationUrl, the host inside another address', () => {
  it('refuses the fiscal host when it is only the path or query of another site', () => {
    expect(verificationUrl('https://evil.example/r?suf.purs.gov.rs/v/?vl=abc')).toBeNull();
    expect(verificationUrl('https://evil.example/suf.purs.gov.rs/v/?vl=abc')).toBeNull();
    expect(
      verificationUrl('https://evil.example/r?u=https://suf.purs.gov.rs/v/?vl=abc'),
    ).toBeNull();
  });

  it('still finds the link after a space, a quote or a bracket', () => {
    const url = 'https://suf.purs.gov.rs/v/?vl=abc';
    expect(verificationUrl('Račun (suf.purs.gov.rs/v/?vl=abc)')).toBe(url);
    expect(verificationUrl('"https://suf.purs.gov.rs/v/?vl=abc"')).toBe(url);
    expect(verificationUrl('[https://suf.purs.gov.rs/v/?vl=abc]')).toBe(url);
  });
});

describe('receipts that are not purchases', () => {
  const answer = (journal: string | null, invoiceType?: number) =>
    parseReceipt(
      base,
      JSON.stringify({
        invoiceRequest: { businessName: 'Restoran', invoiceType, transactionType: 0 },
        invoiceResult: { totalAmount: 600 },
        journal,
      }),
    );

  it('reads what was printed', () => {
    expect(parseJournal(base, fuelJournal).kind).toBe('normal');
    const proforma = fuelJournal.replace('ПРОМЕТ ПРОДАЈА', 'ПРЕДРАЧУН ПРОДАЈА');
    expect(parseJournal(base, proforma).kind).toBe('proforma');
    expect(answer(proforma)?.kind).toBe('proforma');
  });

  it('uses the number in the answer only when nothing is printed', () => {
    expect(answer(null, 2)?.kind).toBe('copy');
    expect(answer(fuelJournal, 1)?.kind).toBe('normal');
    expect(answer(null)?.kind).toBe('normal');
  });
});

describe('answers without a receipt', () => {
  it('does not take an empty answer for a receipt that was read', () => {
    const empty = '{"isValid":false,"invoiceRequest":{},"invoiceResult":{}}';
    expect(parseReceipt(base, empty)).toMatchObject({ status: 'failed' });
    expect(parseReceipt(base, '{"invoiceRequest":{},"invoiceResult":{}}')).toBeNull();
    expect(parseReceipt(base, '<pre>ПИБ: 100000001</pre>')).toBeNull();
  });
});

describe('printed items', () => {
  const header = 'Назив   Цена         Кол.         Укупно';
  const numbers = '     100,00          1          100,00';

  it('joins a name cut at the edge of the paper without a space', () => {
    const cut = 'EVRO PREMIJUM BEZOLOVNI BENZIN SUPER BMB';
    expect(cut).toHaveLength(40);
    expect(journalItems([header, cut, '-95 (Ђ)', numbers])[0]?.name).toBe(`${cut}-95`);
    expect(journalItems([header, 'HLEB BELI', 'SECENI (Ђ)', numbers])[0]?.name).toBe(
      'HLEB BELI SECENI',
    );
  });

  it('reads a weight printed with a dot', () => {
    expect(number('0.535')).toBe(0.535);
  });
});
