// What the apps do without being opened. Lives here, next to backup-tables.ts, because only the
// registry level may know every module.
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useToday } from '@/hooks/use-today';
import { optimizeDb } from '@/lib/db/client';
import { takeDailySnapshot } from '@/lib/db/snapshots';
import { logAppError } from '@/lib/error-log';

import { FeederStartupSync } from './feeder/startup-sync';
import { HabitsStartupSync } from './habits/startup-sync';
import { HealthStartupSync } from './health/startup-sync';
import { MoneyStartupSync } from './money/startup-sync';
import { tidyPictures } from './prints/data/queries';
import { PrintsStartupSync } from './prints/startup-sync';
import { SplitStartupSync } from './split/startup-sync';
import { republishForNewConsumer } from './startup-sync-backfill';
import { WalletStartupSync } from './wallet/startup-sync';

/** Long after the first screen is drawn: none of these is something the user waits for. */
const UPKEEP_DELAY_MS = 8000;

function upkeep() {
  try {
    republishForNewConsumer();
  } catch (error) {
    logAppError('republish', error);
  }
  try {
    tidyPictures();
  } catch (error) {
    logAppError('prints-tidy', error);
  }
  takeDailySnapshot().catch((error: unknown) => logAppError('snapshot', error));
}

function optimize() {
  try {
    optimizeDb();
  } catch (error) {
    logAppError('optimize', error);
  }
}

/**
 * Renders nothing. Each app's own sync, plus the day's copy of the database and the pictures of prints
 * whose time is over.
 */
export function StartupSync() {
  const today = useToday();

  useEffect(() => {
    const timer = setTimeout(upkeep, UPKEEP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [today]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') optimize();
    });
    return () => subscription.remove();
  }, []);

  return (
    <>
      <HabitsStartupSync />
      <HealthStartupSync />
      <MoneyStartupSync />
      <WalletStartupSync />
      <SplitStartupSync />
      <FeederStartupSync />
      <PrintsStartupSync />
    </>
  );
}
