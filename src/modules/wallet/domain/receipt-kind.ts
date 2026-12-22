// What the tax office's receipt really is (pure, tested in receipt-kind.test.ts). A restaurant's
// predračun, a copy and a training receipt look like fiscal receipts and have the same QR code, but
// no money was spent on them, so they must never be added up.
import type { ReceiptKind } from '../data/schema';

export type { ReceiptKind } from '../data/schema';

/** Printed in the receipt's header line: "------- ПРОМЕТ ПРОДАЈА -------". */
const PRINTED: readonly (readonly [RegExp, ReceiptKind])[] = [
  [/^(ПРОМЕТ|PROMET)$/, 'normal'],
  [/^(АВАНС|AVANS)$/, 'advance'],
  [/^(ПРЕДРАЧУН|PREDRAČUN|PREDRACUN)$/, 'proforma'],
  [/^(КОПИЈА|KOPIJA)$/, 'copy'],
  [/^(ОБУКА|OBUKA)$/, 'training'],
];

const HEADER =
  /^[-=\s]*([A-ZА-ЯЂЈЉЊЋЏČĆŠŽĐ]+)\s*[-–]?\s*(?:ПРОДАЈА|РЕФУНДАЦИЈА|PRODAJA|REFUNDACIJA)[-=\s]*$/;

/** The kind in the printed text, or null when its header line is missing or unknown. */
export function printedKind(journal: string): ReceiptKind | null {
  for (const line of journal.split('\n')) {
    const word = HEADER.exec(line.trim().toUpperCase())?.[1];
    const hit = word === undefined ? undefined : PRINTED.find(([re]) => re.test(word));
    if (hit) return hit[1];
  }
  return null;
}

/** The tax office's `invoiceType`: a number, or its name. */
export function kindOfInvoiceType(value: unknown): ReceiptKind | null {
  const byNumber: readonly ReceiptKind[] = ['normal', 'proforma', 'copy', 'training', 'advance'];
  if (typeof value === 'number') return byNumber[value] ?? null;
  if (typeof value !== 'string') return null;
  const name = value.trim().toLowerCase();
  if (/^\d$/.test(name)) return byNumber[Number(name)] ?? null;
  return byNumber.find((kind) => kind === name) ?? null;
}

/** Whether a receipt of this kind is money spent: totals, prices and Money leave the others out. */
export const countsAsSpending = (kind: ReceiptKind) => kind === 'normal' || kind === 'advance';

/** The badge on a receipt that is not an ordinary one. */
export const kindLabel = (kind: ReceiptKind): string | null =>
  ({
    normal: null,
    advance: 'Advance',
    proforma: 'Proforma',
    copy: 'Copy',
    training: 'Training',
  })[kind];
