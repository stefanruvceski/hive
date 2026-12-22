import { parseReceipt, type ReceiptData } from './fiscal-parse';

export type FiscalAnswer =
  { kind: 'body'; text: string } | { kind: 'http'; code: number } | { kind: 'offline' };

/** What to do with a receipt after asking the tax office. */
export type SyncOutcome =
  /** Read: save this. */
  | { kind: 'save'; data: ReceiptData }
  /** The office could not be reached or is down: stay as it was and retry later. */
  | { kind: 'retry' };

const retryable = ' Pull down to try again.';

/**
 * Answers that say nothing about the receipt itself: 0 is a redirect or an oversized answer (a
 * network login page), 401/403 a refusal, 408/425/429 and 5xx a busy office.
 */
const inconclusive = (code: number) =>
  code >= 500 || code === 0 || [401, 403, 408, 425, 429].includes(code);

/** Offline and server errors keep a receipt Pending; an unknown or unreadable receipt becomes Failed. */
export function outcome(base: ReceiptData, answer: FiscalAnswer): SyncOutcome {
  if (answer.kind === 'offline') return { kind: 'retry' };
  if (answer.kind === 'http') {
    if (inconclusive(answer.code)) return { kind: 'retry' };
    return {
      kind: 'save',
      data: {
        ...base,
        status: 'failed',
        error: `The tax office doesn't know this receipt.${retryable}`,
      },
    };
  }
  const parsed = parseReceipt(base, answer.text);
  if (parsed === null) {
    return {
      kind: 'save',
      data: { ...base, status: 'failed', error: `Couldn't read this receipt.${retryable}` },
    };
  }
  return {
    kind: 'save',
    data:
      parsed.status === 'failed'
        ? { ...parsed, error: `${parsed.error ?? ''}${retryable}` }
        : parsed,
  };
}

/** How asking about one receipt ended, for the message the user sees. */
export type SyncResult = 'ok' | 'failed' | 'offline' | 'busy' | 'skipped';

/** What to tell someone who asked for a receipt; null when the receipt itself shows it. */
export function syncMessage(result: SyncResult): string | null {
  if (result === 'offline') {
    return "You're offline. The receipt is saved and is read when you're back online.";
  }
  if (result === 'busy') {
    return "The tax office isn't answering right now. Hive tries again by itself.";
  }
  if (result === 'failed') return "The tax office couldn't give this receipt.";
  return null;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Waits after a busy office: the receipt is fine, so it is never given up. */
const BUSY_WAITS = [MINUTE, 5 * MINUTE, 30 * MINUTE, 2 * HOUR, 12 * HOUR, DAY] as const;
/**
 * Waits after "unknown receipt": an offline cash register may send it days later (it has five), so
 * it is asked over about a week and then left alone until the user asks.
 */
const FAILED_WAITS = [10 * MINUTE, HOUR, 6 * HOUR, DAY, 2 * DAY, 3 * DAY] as const;

/** Failed receipts are no longer asked about by themselves after this many answers. */
export const MAX_FAILED_ATTEMPTS = FAILED_WAITS.length + 1;

/** When to ask again by itself after the `attempts`-th answer (1 = the first). */
export function nextTryAt(result: 'failed' | 'busy', attempts: number, now: number): number {
  const waits = result === 'busy' ? BUSY_WAITS : FAILED_WAITS;
  return now + (waits[Math.min(attempts, waits.length) - 1] ?? DAY);
}

type OpenReceipt = {
  status: 'pending' | 'ok' | 'failed';
  attempts: number;
  nextTryAt: number | null;
};

/** Whether the app should ask about this receipt now without being told to. */
export function isDue(r: OpenReceipt, now: number): boolean {
  if (r.status === 'failed' && r.attempts >= MAX_FAILED_ATTEMPTS) return false;
  // A wait longer than the longest one was stored with the phone's clock set ahead.
  return r.nextTryAt === null || r.nextTryAt <= now || r.nextTryAt > now + 3 * DAY;
}
