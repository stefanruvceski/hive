import { strFromU8, unzipSync } from 'fflate';

import {
  allReceipts,
  ExportCancelledError,
  type ExportProgress,
  type ExportReceipt,
  filterReceipts,
  type ReceiptFilter,
  exportFileBase,
  receiptsCsv,
  receiptsZip,
  receiptsZipAsync,
  receiptsZipName,
  receiptText,
} from './receipt-export';

const receipt = (id: string, over: Partial<ExportReceipt> = {}): ExportReceipt => ({
  id,
  url: `https://suf.purs.gov.rs/v/?vl=${id}`,
  status: 'ok',
  company: 'Maxi d.o.o.',
  shop: 'Maxi 12',
  tin: '100000001',
  total: 837998,
  time: '2026-10-25T14:03:11',
  invoiceNumber: 'AB-1',
  journal: 'ПИБ: 100000001',
  note: '',
  addedAt: 1,
  ...over,
});

describe('receiptsZipName', () => {
  it('names the archive after the day', () => {
    expect(receiptsZipName('2026-12-15')).toBe('hive-receipts-2026-12-15.zip');
  });
});

describe('exportFileBase', () => {
  it('is the receipt time, the shop in safe Latin letters and a short id', () => {
    const r = receipt('abcdef123456', {
      company: null,
      shop: 'ЂУРЂЕВИЋ Продавница 7',
      tin: null,
      time: '2026-10-25T14:03:11',
    });
    expect(exportFileBase(r, new Set())).toBe('2026-10-25_1403_djurdjevic-prodavnica-7_abcdef');
  });

  it('uses the scan time while the receipt is not read yet', () => {
    const r = receipt('pending1', {
      status: 'pending',
      time: null,
      company: null,
      shop: null,
      tin: null,
      // Local time, like the printed time of a receipt that was read (D20).
      addedAt: new Date(2026, 11, 1, 9, 5).getTime(),
    });
    expect(exportFileBase(r, new Set())).toBe('2026-12-01_0905_receipt_pendin');
  });

  it('never gives two receipts the same name', () => {
    const used = new Set<string>();
    const a = exportFileBase(receipt('same-id-1'), used);
    const b = exportFileBase(receipt('same-id-2'), used);
    expect(a).not.toBe(b);
    expect(b).toBe(`${a}-2`);
  });
});

describe('receiptText', () => {
  it('is the receipt as printed, with its link at the end', () => {
    const r = receipt('r1', { journal: 'ПИБ: 100000001\nУКУПНО 8.379,98' });
    expect(receiptText(r)).toBe(`ПИБ: 100000001\nУКУПНО 8.379,98\n\n${r.url}\n`);
  });

  it('says the receipt is not read yet and keeps the link', () => {
    const r = receipt('r1', { status: 'pending', journal: null });
    expect(receiptText(r)).toBe(`Not read from the tax office yet.\n\n${r.url}\n`);
  });
});

describe('exportFileBase safety', () => {
  it('keeps path characters out of the name (Zip Slip)', () => {
    const r = receipt('../../x', { time: '2026-10-25T1/:0' });
    const name = exportFileBase(r, new Set());
    expect(name).not.toMatch(/[/\\]|\.\./);
  });
});

describe('receiptsCsv defusing', () => {
  it('prefixes a formula-like note with an apostrophe', () => {
    const csv = receiptsCsv([{ file: 'a', receipt: receipt('r1', { note: '+cmd|calc' }) }]);
    expect(csv).toContain(",'+cmd|calc,");
  });
});

describe('receiptsCsv', () => {
  it('has a header, one row per receipt and quotes what needs it', () => {
    const csv = receiptsCsv([
      { file: 'a', receipt: receipt('r1', { note: 'gorivo, "put"', total: 837998 }) },
      { file: 'b', receipt: receipt('r2', { status: 'failed', total: null, time: null }) },
    ]);
    const lines = csv.replace(/^﻿/, '').trimEnd().split('\r\n');
    expect(csv.startsWith('﻿')).toBe(true);
    expect(lines[0]).toBe(
      'file,date,time,shop,company,pib,total_rsd,invoice_number,status,note,url',
    );
    expect(lines[1]).toBe(
      'a,2026-10-25,14:03,Maxi,Maxi d.o.o.,100000001,8379.98,AB-1,ok,"gorivo, ""put""",https://suf.purs.gov.rs/v/?vl=r1',
    );
    expect(lines[2]).toMatch(
      /^b,\d{4}-\d{2}-\d{2},\d{2}:\d{2},Maxi,Maxi d\.o\.o\.,100000001,,AB-1,failed,,/,
    );
    expect(lines).toHaveLength(3);
  });
});

describe('receiptsZip', () => {
  it('holds the CSV and a QR image and a text file for every receipt', () => {
    const rs = [receipt('r1'), receipt('r2', { time: '2026-11-02T08:00:00' })];
    const files = unzipSync(receiptsZip(rs));
    const names = Object.keys(files).sort();
    const file = (name: string) => files[name] ?? new Uint8Array(0);

    expect(names).toEqual([
      '2026-10-25_1403_maxi_r1.png',
      '2026-10-25_1403_maxi_r1.txt',
      '2026-11-02_0800_maxi_r2.png',
      '2026-11-02_0800_maxi_r2.txt',
      'receipts.csv',
    ]);
    expect(Array.from(file('2026-10-25_1403_maxi_r1.png').subarray(0, 4))).toEqual([
      137, 80, 78, 71,
    ]);
    expect(strFromU8(file('2026-11-02_0800_maxi_r2.txt'))).toContain(rs[1]?.url);
    expect(strFromU8(file('receipts.csv'))).toContain('2026-11-02_0800_maxi_r2');
  });

  it('is just the CSV header when there are no receipts', () => {
    const files = unzipSync(receiptsZip([]));
    expect(Object.keys(files)).toEqual(['receipts.csv']);
  });
});

describe('receiptsZipAsync', () => {
  it('builds the same files as receiptsZip, yielding between batches', async () => {
    const many = Array.from({ length: 30 }, (_, i) => receipt(`r${i}`));
    const names = (zip: Uint8Array) => Object.keys(unzipSync(zip)).sort();
    expect(names(await receiptsZipAsync(many))).toEqual(names(receiptsZip(many)));
  });
});

describe('receiptsZipAsync, progress and cancel', () => {
  const many = Array.from({ length: 12 }, (_, i) => receipt(`r${i}`));

  it('holds the same bytes per file as the plain ZIP', async () => {
    expect(unzipSync(await receiptsZipAsync(many))).toEqual(unzipSync(receiptsZip(many)));
  });

  it('says how far it is, up to the last receipt', async () => {
    const seen: ExportProgress[] = [];
    await receiptsZipAsync(many, { onProgress: (p) => seen.push(p) });
    expect(seen.at(-1)).toEqual({ done: 12, total: 12 });
    expect(seen.map((p) => p.done)).toEqual([...seen.map((p) => p.done)].sort((a, b) => a - b));
  });

  it('stops when it is cancelled', async () => {
    const stop = new AbortController();
    const run = receiptsZipAsync(many, { onProgress: () => stop.abort(), signal: stop.signal });
    await expect(run).rejects.toBeInstanceOf(ExportCancelledError);
  });
});

describe('items.csv', () => {
  const item = { name: 'Mleko, 1L', quantity: 2, unitPrice: 14990, total: 29980 };

  it('has one row per line, tied to its receipt by the file name', () => {
    const r = receipt('r1', { items: [{ ...item, unit: 'KOM', vat: 'Ђ' }] });
    const files = unzipSync(receiptsZip([r]));
    const lines = strFromU8(files['items.csv'] ?? new Uint8Array(0))
      .trimEnd()
      .split('\r\n');
    expect(lines[0]).toContain('file,date,shop,line,name,quantity');
    expect(lines[1]).toBe(
      '2026-10-25_1403_maxi_r1,2026-10-25,Maxi,1,"Mleko, 1L",2,KOM,149.90,299.80,Ђ',
    );
  });

  it('says in receipts.csv that a proforma is not a purchase', () => {
    expect(receiptsCsv([{ file: 'a', receipt: receipt('r1', { kind: 'proforma' }) }])).toContain(
      ',AB-1,proforma,',
    );
  });
});

describe('filterReceipts', () => {
  const rs = [
    receipt('dec', { time: '2026-12-02T10:00:00', buyerTin: '104052135' }),
    receipt('nov', { time: '2026-11-02T10:00:00', buyerTin: null }),
    receipt('last-year', { time: '2025-12-31T10:00:00' }),
  ];
  const ids = (filter: Partial<ReceiptFilter>, today = '2026-12-15') =>
    filterReceipts(rs, { ...allReceipts, ...filter }, today).map((r) => r.id);

  it('by period', () => {
    expect(ids({})).toEqual(['dec', 'nov', 'last-year']);
    expect(ids({ period: 'month' })).toEqual(['dec']);
    expect(ids({ period: 'last-month' })).toEqual(['nov']);
    expect(ids({ period: 'last-month' }, '2026-01-15')).toEqual(['last-year']);
    expect(ids({ period: 'year' })).toEqual(['dec', 'nov']);
    expect(ids({ period: 'last-year' })).toEqual(['last-year']);
  });

  it('by owner', () => {
    expect(ids({ owner: 'personal' })).toEqual(['nov', 'last-year']);
    expect(ids({ owner: '104052135' })).toEqual(['dec']);
  });
});
