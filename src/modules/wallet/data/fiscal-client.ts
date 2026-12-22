// The only place in Wallet that calls the network: the tax office (suf.purs.gov.rs, public, no key).
import { ApiError, publicText } from '@/lib/api';

import { FISCAL_HOST } from '../domain/fiscal-parse';
import type { FiscalAnswer } from '../domain/receipt-sync';

/** Whether `url` points at the tax office itself: nothing else is ever asked. */
function isFiscalUrl(url: string) {
  try {
    return new URL(url).hostname.toLowerCase() === FISCAL_HOST;
  } catch {
    return false;
  }
}

/** The request was given up by its own timer: there is a network, the office is slow. */
const timedOut = (error: unknown) =>
  error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');

/** Asks the tax office for a receipt by its QR link; never throws. Parsing is in the domain. */
export async function fetchFiscal(url: string): Promise<FiscalAnswer> {
  // Another host is answered like a refusal from the office: the receipt is marked failed.
  if (!isFiscalUrl(url)) return { kind: 'http', code: 400 };
  try {
    return { kind: 'body', text: await publicText(url, 30_000) };
  } catch (error) {
    if (error instanceof ApiError) return { kind: 'http', code: error.status };
    // 408: asked again later, without stopping the other receipts as "offline" does.
    return timedOut(error) ? { kind: 'http', code: 408 } : { kind: 'offline' };
  }
}
