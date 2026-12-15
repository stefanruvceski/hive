import { strToU8, type Zippable, zipSync } from 'fflate';

import { latin } from './fiscal-parse';
import { qrPng } from './qr-png';
import { shopTitle } from './shop-brands';

// Every receipt in one ZIP (pure, unit tested): its QR code as a PNG, its printed text, and a CSV
// list of all of them. data/receipt-zip-file.ts writes the bytes to the folder the user picks.

export type ExportReceipt = {
  id: string;
  url: string;
  status: 'pending' | 'ok' | 'failed';
  company: string | null;
  shop: string | null;
  tin: string | null;
  /** Minor units (para). */
  total: number | null;
  /** Belgrade local time, `YYYY-MM-DDTHH:mm:ss`. */
  time: string | null;
  invoiceNumber: string | null;
  journal: string | null;
  note: string;
  /** Epoch milliseconds the receipt was scanned. */
  addedAt: number;
};

export const receiptsZipName = (today: string) => `hive-receipts-${today}.zip`;

/** `YYYY-MM-DDTHH:mm`: when the receipt was issued, else when it was scanned. */
const when = (r: ExportReceipt) => (r.time ?? new Date(r.addedAt).toISOString()).slice(0, 16);

function slug(text: string): string {
  const s = (latin(text) ?? text)
    .replace(/[Đđ]/g, 'dj')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return s || 'receipt';
}

/** A file name (no extension) for the receipt that is not in `used` yet; adds it to `used`. */
export function exportFileBase(r: ExportReceipt, used: Set<string>): string {
  const t = when(r);
  const base = `${t.slice(0, 10)}_${t.slice(11, 13)}${t.slice(14, 16)}_${slug(shopTitle(r))}_${r.id.slice(0, 6)}`;
  let name = base;
  for (let n = 2; used.has(name); n++) name = `${base}-${n}`;
  used.add(name);
  return name;
}

/** The receipt as printed with its link; a note instead when it has not been read yet. */
export function receiptText(r: ExportReceipt): string {
  const body = r.journal?.trim() ? r.journal.trimEnd() : 'Not read from the tax office yet.';
  return `${body}\n\n${r.url}\n`;
}

const quote = (cell: string) => (/[",\r\n;]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell);
const amount = (minor: number | null) => (minor === null ? '' : (minor / 100).toFixed(2));

const csvHeader = [
  'file',
  'date',
  'time',
  'shop',
  'company',
  'pib',
  'total_rsd',
  'invoice_number',
  'status',
  'note',
  'url',
] as const;

/** One row per receipt, UTF-8 with a byte-order mark so spreadsheets open it correctly. */
export function receiptsCsv(rows: readonly { file: string; receipt: ExportReceipt }[]): string {
  const lines = [
    [...csvHeader],
    ...rows.map(({ file, receipt: r }) => {
      const t = when(r);
      return [
        file,
        t.slice(0, 10),
        t.slice(11, 16),
        shopTitle(r),
        r.company ?? '',
        r.tin?.trim() ?? '',
        amount(r.total),
        r.invoiceNumber ?? '',
        r.status,
        r.note,
        r.url,
      ];
    }),
  ];
  return `﻿${lines.map((cells) => cells.map(quote).join(',')).join('\r\n')}\r\n`;
}

/** The ZIP: `receipts.csv` plus `<name>.png` (QR code) and `<name>.txt` for every receipt. */
export function receiptsZip(receipts: readonly ExportReceipt[]): Uint8Array {
  const used = new Set<string>();
  const rows = receipts.map((receipt) => ({ file: exportFileBase(receipt, used), receipt }));
  const files: Zippable = { 'receipts.csv': strToU8(receiptsCsv(rows)) };
  for (const { file, receipt } of rows) {
    // PNG is already compressed: store it as is.
    files[`${file}.png`] = [qrPng(receipt.url), { level: 0 }];
    files[`${file}.txt`] = strToU8(receiptText(receipt));
  }
  return zipSync(files, { level: 6 });
}
