import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useToday } from '@/hooks/use-today';
import { logAppError } from '@/lib/error-log';

import { useRates } from './data/queries';
import { useReceiptSync } from './data/receipt-import';
import { useCatchUpRecurring, useRecurring } from './data/recurring-queries';

/** Coming back to the app checks again at most this often. */
const RECHECK_MS = 60 * 60 * 1000;

/**
 * Renders nothing; keeps Money up to date without opening it, so Home's widget is right: imports
 * Wallet's receipts and creates what recurring rules owe. Starts once the app is idle, because the
 * first screen must not wait for it.
 */
export function MoneyStartupSync() {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (typeof requestIdleCallback !== 'function') {
      const timer = setTimeout(() => setIdle(true), 0);
      return () => clearTimeout(timer);
    }
    const handle = requestIdleCallback(() => setIdle(true), { timeout: 5000 });
    return () => cancelIdleCallback(handle);
  }, []);
  return idle ? <Sync /> : null;
}

function Sync() {
  const today = useToday();
  // Reads the outbox when it mounts and after every published event.
  useReceiptSync();
  // A new or changed rule, a rate one waits for and a new day each start another run; a run that
  // finds nothing changes neither list, so it does not start the next one.
  const { data: rules } = useRecurring();
  const { data: rates } = useRates();
  const { mutate } = useCatchUpRecurring();
  const lastRun = useRef(0);

  useEffect(() => {
    if (!rules || !rates || rules.length === 0) return;
    const run = () => {
      lastRun.current = Date.now();
      mutate(today, { onError: (error) => logAppError('money.recurring', error) });
    };
    run();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - lastRun.current >= RECHECK_MS) run();
    });
    return () => subscription.remove();
  }, [rules, rates, today, mutate]);

  return null;
}
