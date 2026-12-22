import { strToU8, Zip, ZipDeflate, ZipPassThrough, type Zippable, zipSync } from 'fflate';

import { latin } from './fiscal-parse';
import { qrPng } from './qr-png';
import { localTime } from './receipt-events';
import type { ReceiptKind } from './receipt-kind';
import { receiptDate } from './receipt-stats';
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
  /** Missing = an ordinary receipt. */
  kind?: ReceiptKind;
  /** The buyer's PIB; null or missing = personal. */
  buyerTin?: string | null;
  items?: readonly ExportItem[];
};

/** One line of a receipt; money in minor units (para). */
export type ExportItem = {
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
  unit: string | null;
  vat: string | null;
};

export type ReceiptPeriod = 'all' | 'month' | 'last-month' | 'year' | 'last-year';
/** Which receipts are shown and exported: whose, and from when. */
export type ReceiptFilter = {
  period: ReceiptPeriod;
  /** `all`, `personal`, or the PIB of a business. */
  owner: string;
};
export const allReceipts: ReceiptFilter = { period: 'all', owner: 'all' };

/** The start of the dates in `period` (`2026-12`, `2026`), seen from `today`; '' = any date. */
function periodPrefix(period: ReceiptPeriod, today: string): string {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  switch (period) {
    case 'all':
      return '';
    case 'month':
      return today.slice(0, 7);
    case 'last-month':
      return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`;
    case 'year':
      return String(year);
    case 'last-year':
      return String(year - 1);
  }
}

/** The receipts of one owner and period; a receipt not read yet counts by the day it was scanned. */
export function filterReceipts<
  T extends { time: string | null; addedAt: number; buyerTin?: string | null },
>(receipts: readonly T[], filter: ReceiptFilter, today: string): T[] {
  const prefix = periodPrefix(filter.period, today);
  return receipts.filter((r) => {
    const mine =
      filter.owner === 'all' ||
      (filter.owner === 'personal' ? !r.buyerTin : r.buyerTin === filter.owner);
    return mine && (prefix === '' || receiptDate(r).startsWith(prefix));
  });
}

export const receiptsZipName = (today: string) => `hive-receipts-${today}.zip`;

/** `YYYY-MM-DDTHH:mm`: when the receipt was issued, else when it was scanned. */
const when = (r: ExportReceipt) => (r.time ?? localTime(new Date(r.addedAt))).slice(0, 16);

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
  // Only digits, letters, "-" and "_" reach the name: a stored time or id can never add a "/" or
  // ".." and write outside the ZIP's folder when it is unpacked (Zip Slip).
  const t = when(r).replace(/[^0-9T:-]/g, '0');
  const id = r.id.slice(0, 6).replace(/[^A-Za-z0-9_-]/g, '_');
  const base = `${t.slice(0, 10)}_${t.slice(11, 13)}${t.slice(14, 16)}_${slug(shopTitle(r))}_${id}`;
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

/**
 * A text cell a spreadsheet would run as a formula ("=", "+", "-", "@", tab, CR first) gets a
 * leading apostrophe; plain numbers such as "-12.50" stay numbers.
 */
const defuse = (cell: string) =>
  /^[=+\-@\t\r]/.test(cell) && !/^-?\d+(\.\d+)?$/.test(cell) ? `'${cell}` : cell;
const quote = (raw: string) => {
  const cell = defuse(raw);
  return /[",\r\n;]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
};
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
        // A proforma or a copy is not a purchase: whoever adds the rows up has to see that.
        r.status === 'ok' && r.kind && r.kind !== 'normal' ? r.kind : r.status,
        r.note,
        r.url,
      ];
    }),
  ];
  return `﻿${lines.map((cells) => cells.map(quote).join(',')).join('\r\n')}\r\n`;
}

const itemsHeader = [
  'file',
  'date',
  'shop',
  'line',
  'name',
  'quantity',
  'unit',
  'unit_price_rsd',
  'total_rsd',
  'vat_label',
] as const;

/** One row per receipt line, for a spreadsheet: `file` is the same as in `receipts.csv`. */
export function itemsCsv(rows: readonly { file: string; receipt: ExportReceipt }[]): string {
  const lines = rows.flatMap(({ file, receipt: r }) =>
    (r.items ?? []).map((item, index) => [
      file,
      when(r).slice(0, 10),
      shopTitle(r),
      String(index + 1),
      item.name,
      String(item.quantity),
      item.unit ?? '',
      amount(item.unitPrice),
      amount(item.total),
      item.vat ?? '',
    ]),
  );
  const table = [[...itemsHeader], ...lines];
  return `\uFEFF${table.map((cells) => cells.map(quote).join(',')).join('\r\n')}\r\n`;
}

/** The lists at the top of the ZIP; no items file when no receipt has any. */
function csvFiles(rows: readonly { file: string; receipt: ExportReceipt }[]) {
  const files = [{ name: 'receipts.csv', bytes: strToU8(receiptsCsv(rows)) }];
  if (rows.some(({ receipt }) => receipt.items?.length)) {
    files.push({ name: 'items.csv', bytes: strToU8(itemsCsv(rows)) });
  }
  return files;
}

/** Pixels per module: a till or a phone reads it easily, and it draws three times faster than 8. */
const QR_SCALE = 4;

function exportRows(receipts: readonly ExportReceipt[]) {
  const used = new Set<string>();
  return receipts.map((receipt) => ({ file: exportFileBase(receipt, used), receipt }));
}

/** The ZIP: `receipts.csv`, `items.csv`, and `<name>.png` (QR code) and `<name>.txt` per receipt. */
export function receiptsZip(receipts: readonly ExportReceipt[]): Uint8Array {
  const rows = exportRows(receipts);
  const files: Zippable = {};
  for (const { name, bytes } of csvFiles(rows)) files[name] = bytes;
  for (const { file, receipt } of rows) {
    // PNG is already compressed: store it as is.
    files[`${file}.png`] = [qrPng(receipt.url, { scale: QR_SCALE }), { level: 0 }];
    files[`${file}.txt`] = strToU8(receiptText(receipt));
  }
  return zipSync(files, { level: 6 });
}

/** The user stopped the export. */
export class ExportCancelledError extends Error {
  constructor() {
    super('Export cancelled');
    this.name = 'ExportCancelledError';
  }
}

export type ExportProgress = { done: number; total: number };

/** How long the export may hold the JS thread before it lets the screen draw (half a frame). */
const SLICE_MS = 8;

/**
 * The same ZIP as `receiptsZip`, one receipt at a time with a pause whenever a slice of time is
 * used up, so the screen keeps moving, shows the progress and can cancel.
 */
export async function receiptsZipAsync(
  receipts: readonly ExportReceipt[],
  { onProgress, signal }: { onProgress?: (p: ExportProgress) => void; signal?: AbortSignal } = {},
): Promise<Uint8Array> {
  const rows = exportRows(receipts);
  const chunks: Uint8Array[] = [];
  let failure: Error | null = null;
  const zip = new Zip((error, chunk) => {
    if (error) failure = error;
    else chunks.push(chunk);
  });
  const add = (name: string, bytes: Uint8Array, compress: boolean) => {
    const entry = compress ? new ZipDeflate(name, { level: 6 }) : new ZipPassThrough(name);
    zip.add(entry);
    entry.push(bytes, true);
  };

  for (const { name, bytes } of csvFiles(rows)) add(name, bytes, true);
  let sliceStart = Date.now();
  for (const [index, { file, receipt }] of rows.entries()) {
    add(`${file}.png`, qrPng(receipt.url, { scale: QR_SCALE }), false);
    add(`${file}.txt`, strToU8(receiptText(receipt)), true);
    if (Date.now() - sliceStart < SLICE_MS && index < rows.length - 1) continue;
    onProgress?.({ done: index + 1, total: rows.length });
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (signal?.aborted) throw new ExportCancelledError();
    sliceStart = Date.now();
  }
  zip.end();
  if (failure) throw failure;

  const out = new Uint8Array(chunks.reduce((size, chunk) => size + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}
