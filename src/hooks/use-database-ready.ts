import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { useEffect, useState } from 'react';

import { enableForeignKeys, getDb } from '@/lib/db/client';
import migrations from '@/lib/db/migrations/migrations';

export type DatabaseState = { success: boolean; error: Error | undefined };

/**
 * Applies every pending migration, then switches foreign keys on (docs/agent-rules/07 §8). The
 * order matters: see `enableForeignKeys`. Screens render only once this reports success.
 */
export function useDatabaseReady(): DatabaseState {
  const [state, setState] = useState<DatabaseState>({ success: false, error: undefined });
  useEffect(() => {
    let live = true;
    migrate(getDb(), migrations)
      .then(() => {
        enableForeignKeys();
        if (live) setState({ success: true, error: undefined });
      })
      .catch((error: unknown) => {
        const wrapped = error instanceof Error ? error : new Error(String(error));
        if (live) setState({ success: false, error: wrapped });
      });
    return () => {
      live = false;
    };
  }, []);
  return state;
}
