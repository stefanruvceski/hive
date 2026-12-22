import { useToday } from '@/hooks/use-today';
import type { HomeSummaryResult } from '@/utils/home-summary';

import { useCards } from './queries';
import { useMonthReceipts } from './receipt-queries';
import { walletHomeSummary } from '../domain/home-summary';

/**
 * Wallet's widget on Home's Today section: what this month's receipts add up to. Data first: once
 * the data is in it keeps showing it, even if a background refetch fails.
 */
export function useWalletHomeSummary(): HomeSummaryResult {
  const today = useToday();
  // Only this month: Home opens with the app, and years of receipts are not needed for one number.
  const receipts = useMonthReceipts(today.slice(0, 7));
  const cards = useCards();

  if (receipts.data && cards.data) {
    return {
      status: 'success',
      summary: walletHomeSummary(
        receipts.data.receipts,
        cards.data.length,
        today,
        receipts.data.hasReceipts,
      ),
    };
  }
  if (receipts.isError || cards.isError) return { status: 'error' };
  return { status: 'pending' };
}
