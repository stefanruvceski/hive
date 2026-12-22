// Shared event contract between modules (ADR 0003). Pure types and parsing: no database, no React.

/** One line of a receipt, amounts in minor units (para). */
export type ReceiptEventItem = {
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
  vatLabel: string | null;
  /** Position of the line on the receipt, from 0 (older events: the array index). */
  line?: number;
};

/**
 * What the paper is. Only `normal` and `advance` are money spent: a producer publishes nothing for the
 * others, and a delete when a receipt turns out to be one of them.
 */
export const receiptEventKinds = ['normal', 'advance', 'proforma', 'copy', 'training'] as const;
export type ReceiptEventKind = (typeof receiptEventKinds)[number];

/** The receipt as a consumer needs it. `version` is part of the payload (ADR 0003 §6). */
export type ReceiptPayloadV1 = {
  version: 1;
  receiptId: string;
  /** Stable key of the receipt (the `vl` of its link); a consumer's `source_ref`. */
  sourceRef: string;
  shop: string;
  /** Owner PIB; null = personal. */
  pib: string | null;
  /** Negative for a refund. */
  total: number;
  currency: string;
  /** ISO timestamp the receipt was issued. */
  issuedAt: string;
  /** Empty when the tax office gives the total only; they may also not add up to `total`. */
  items: ReceiptEventItem[];
  /**
   * Added after v1 shipped, so older events lack them (ADR 0003 §6: consumers handle both).
   * The shop's PIB (who sold; `pib` above is the buyer's), the company as printed, the tax
   * office's refund flag, the kind of receipt (missing = normal).
   */
  shopPib?: string | null;
  company?: string | null;
  refund?: boolean;
  kind?: ReceiptEventKind;
};

export type ReceiptDeletedPayloadV1 = { version: 1; receiptId: string; sourceRef: string };

export type HiveEvent =
  | { type: 'receipt.scanned'; payload: ReceiptPayloadV1 }
  | { type: 'receipt.updated'; payload: ReceiptPayloadV1 }
  | { type: 'receipt.deleted'; payload: ReceiptDeletedPayloadV1 };

export type HiveEventType = HiveEvent['type'];

export type StoredEvent = {
  id: number;
  type: string;
  version: number;
  payload: unknown;
  createdAt: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const isString = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isOptional = (value: unknown, check: (v: unknown) => boolean) =>
  value === undefined || value === null || check(value);

function isItem(value: unknown): value is ReceiptEventItem {
  return (
    isRecord(value) &&
    isString(value.name) &&
    isNumber(value.quantity) &&
    isNumber(value.unitPrice) &&
    isNumber(value.total) &&
    isOptional(value.vatLabel, isString) &&
    isOptional(value.line, isNumber)
  );
}

function isReceipt(payload: Record<string, unknown>): payload is ReceiptPayloadV1 {
  return (
    isString(payload.receiptId) &&
    isString(payload.sourceRef) &&
    isString(payload.shop) &&
    isOptional(payload.pib, isString) &&
    isNumber(payload.total) &&
    isString(payload.currency) &&
    isString(payload.issuedAt) &&
    Array.isArray(payload.items) &&
    payload.items.every(isItem) &&
    isOptional(payload.shopPib, isString) &&
    isOptional(payload.company, isString) &&
    isOptional(payload.refund, (v) => typeof v === 'boolean') &&
    isOptional(payload.kind, (v) => receiptEventKinds.some((kind) => kind === v))
  );
}

/**
 * A stored row as a known event, or null for an unknown type/version or a payload that does not
 * have the shape its type promises (consumers skip those instead of crashing on them).
 */
export function parseEvent(stored: StoredEvent): HiveEvent | null {
  const { payload } = stored;
  if (!isRecord(payload) || payload.version !== 1 || stored.version !== 1) return null;
  switch (stored.type) {
    case 'receipt.scanned':
    case 'receipt.updated':
      return isReceipt(payload) ? { type: stored.type, payload } : null;
    case 'receipt.deleted':
      return isString(payload.receiptId) && isString(payload.sourceRef)
        ? { type: 'receipt.deleted', payload: payload as ReceiptDeletedPayloadV1 }
        : null;
    default:
      return null;
  }
}
