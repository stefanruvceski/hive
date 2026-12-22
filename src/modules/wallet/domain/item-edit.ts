// What is typed when a receipt line is corrected (pure, tested in item-edit.test.ts).
import { amountError, normalizeDecimal, parseAmount } from '@/utils/amount';

/** "0.535", "0,535" and "1.200,5" as a number above zero; null for anything else. */
export function parseQuantity(text: string): number | null {
  const plain = normalizeDecimal(text);
  if (!/^\d{1,9}(\.\d{1,6})?$/.test(plain)) return null;
  const quantity = Number(plain);
  return quantity > 0 ? quantity : null;
}

/** A unit price in para; unlike an amount of money it may be zero (a free bag). */
export function parsePrice(text: string): number | null {
  if (/^0(\.0{1,2})?$/.test(normalizeDecimal(text))) return 0;
  return parseAmount(text);
}

/** Why a line cannot be saved as typed; null when it can. */
export function itemProblem(quantity: string, price: string): string | null {
  if (parseQuantity(quantity) === null) return 'Enter a quantity greater than zero.';
  return parsePrice(price) === null ? amountError(price) : null;
}
