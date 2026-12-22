import type { ReceiptEventItem, ReceiptPayloadV1 } from '@/lib/events/types';

import { cleanItemName, type ReceiptItemData } from './fiscal-parse';
import type { ReceiptKind } from './receipt-kind';

/** Dinars (major units, as the tax office writes them) as para. */
export const toMinor = (value: number) => Math.round(value * 100);

export type StoredItem = {
  name: string;
  quantity: number;
  /** Para. */
  unitPrice: number;
  /** Para. */
  total: number;
  unit: string | null;
  vat: string | null;
  /** The line's place on the receipt as first read; stays the same when an earlier line is deleted. */
  position?: number;
};

export const toStoredItem = (i: ReceiptItemData): StoredItem => ({
  name: i.name,
  quantity: i.quantity,
  unitPrice: toMinor(i.unitPrice),
  total: toMinor(i.total),
  unit: i.unit,
  vat: i.vat,
});

/** A corrected price or quantity: the line total follows. */
export const repriced = (item: StoredItem, quantity: number, unitPrice: number): StoredItem => ({
  ...item,
  quantity,
  unitPrice,
  total: Math.round(quantity * unitPrice),
});

type EventReceipt = {
  id: string;
  sourceKey: string;
  shop: string | null;
  company: string | null;
  buyerTin: string | null;
  tin: string | null;
  refund: boolean;
  total: number | null;
  time: string | null;
  addedAt: number;
  kind?: ReceiptKind;
};

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * How far the lines are from the total, in para (total minus lines); 0 when they add up, when no
 * line was read, or when the difference is only rounding. Refund lines may be printed positive.
 */
export function itemsGap(total: number | null, items: readonly { total: number }[]): number {
  if (total === null || items.length === 0) return 0;
  const lines = items.reduce((sum, i) => sum + i.total, 0);
  const gap = Math.abs(total) - Math.abs(lines);
  return Math.abs(gap) < 100 ? 0 : gap;
}

/** The phone's local time as `YYYY-MM-DDTHH:mm:ss`, like a printed receipt time (no zone). */
export function localTime(d: Date): string {
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  );
}

/** What other modules get to know about a receipt (ADR 0003). */
export function receiptPayload(r: EventReceipt, items: readonly StoredItem[]): ReceiptPayloadV1 {
  return {
    version: 1,
    receiptId: r.id,
    sourceRef: r.sourceKey,
    shop: r.shop ?? r.company ?? 'Receipt',
    pib: r.buyerTin,
    total: r.total ?? 0,
    currency: 'RSD',
    // Belgrade local time as printed; a scan whose time is unknown falls back to when it was scanned.
    issuedAt: r.time ?? localTime(new Date(r.addedAt)),
    shopPib: r.tin?.trim() || null,
    company: r.company,
    refund: r.refund || (r.total ?? 0) < 0,
    kind: r.kind,
    items: items.map((i, index): ReceiptEventItem => ({
      line: i.position ?? index,
      name: cleanItemName(i.name),
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      total: i.total,
      vatLabel: i.vat,
    })),
  };
}

/** A PIB is nine digits. */
export const isPib = (value: string) => /^\d{9}$/.test(value.trim());
