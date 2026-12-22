import { useEffect, useState } from 'react';

import { upgradeDb } from '@/lib/db/upgrade';
import { logAppError } from '@/lib/error-log';

export type DatabaseState = { success: boolean; error: Error | undefined };

/**
 * Brings the database up to date (`upgradeDb`: a copy first, every pending migration, then foreign
 * keys on; docs/agent-rules/07 §8). Screens render only once this reports success.
 */
export function useDatabaseReady(): DatabaseState {
  const [state, setState] = useState<DatabaseState>({ success: false, error: undefined });
  useEffect(() => {
    let live = true;
    upgradeDb()
      .then(() => {
        if (live) setState({ success: true, error: undefined });
      })
      .catch((error: unknown) => {
        logAppError('database', error);
        const wrapped = error instanceof Error ? error : new Error(String(error));
        if (live) setState({ success: false, error: wrapped });
      });
    return () => {
      live = false;
    };
  }, []);
  return state;
}
