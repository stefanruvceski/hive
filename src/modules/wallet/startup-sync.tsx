import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useToday } from '@/hooks/use-today';
import { logAppError } from '@/lib/error-log';

import { scheduleKeepReminders, useKeepReminderTap } from './data/keep-notifications';
import { receiptKeys, useKeptReceipts } from './data/receipt-queries';
import { syncOpenReceipts } from './data/receipt-sync';
import { planKeepReminders } from './domain/keep-reminders';

/** The first screen is drawn and settled by then. */
const START_DELAY_MS = 2000;
/** Coming back to the app checks again at most this often. */
const RECHECK_MS = 60 * 1000;

// Survives the component remounting: one tap opens the receipt once.
let opened: string | null = null;

/**
 * Renders nothing. Reads receipts scanned offline when the app opens, comes back or a new day
 * starts, without opening Wallet, so Money and Home know them too; keeps the "last day to return"
 * reminders scheduled and opens the receipt when one is tapped.
 */
export function WalletStartupSync() {
  const queryClient = useQueryClient();
  const today = useToday();
  const kept = useKeptReceipts().data;
  const tap = useKeepReminderTap();

  useEffect(() => {
    let last = 0;
    const run = () => {
      last = Date.now();
      syncOpenReceipts({
        onChange: () => void queryClient.invalidateQueries({ queryKey: receiptKeys.all() }),
      }).catch((error: unknown) => logAppError('wallet.sync', error));
    };
    const timer = setTimeout(run, START_DELAY_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - last > RECHECK_MS) run();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [queryClient, today]);

  useEffect(() => {
    if (!kept) return;
    scheduleKeepReminders(planKeepReminders(kept, new Date())).catch((error: unknown) =>
      logAppError('wallet.reminders', error),
    );
  }, [kept, today]);

  const tapKey = tap?.key;
  const receiptId = tap?.receiptId;
  useEffect(() => {
    if (!tapKey || !receiptId || tapKey === opened) return;
    opened = tapKey;
    router.push({ pathname: '/wallet/receipt/[id]', params: { id: receiptId } });
  }, [tapKey, receiptId]);

  return null;
}
