import type { QueryClient } from '@tanstack/react-query';

// Hierarchical key factory — every key for this module comes from here (07 §1). No code, token or
// ID is ever part of a key: failed keys are logged.
export const feederKeys = {
  all: ['feeder'] as const,
  account: () => [...feederKeys.all, 'account'] as const,
  /** One sign-in; `attempt` counts them on this screen. */
  login: (attempt: number) => [...feederKeys.all, 'login', attempt] as const,
  found: () => [...feederKeys.all, 'found'] as const,
  /** Everything below comes from the phone's own database. */
  local: () => [...feederKeys.all, 'local'] as const,
  status: () => [...feederKeys.local(), 'status'] as const,
  settings: () => [...feederKeys.local(), 'settings'] as const,
  presets: () => [...feederKeys.local(), 'presets'] as const,
  log: () => [...feederKeys.local(), 'log'] as const,
  overrides: () => [...feederKeys.local(), 'overrides'] as const,
  /** Asking the feeder itself. */
  read: () => [...feederKeys.all, 'read'] as const,
  watch: (logId: string, portions: number, reportBefore: number | null) =>
    [...feederKeys.all, 'watch', logId, portions, reportBefore] as const,
};

/** Changes to the schedule wait for each other: two at once would each undo the other's. */
export const planScope = { id: 'feeder-plan' };

/** The database was written: screens keep what they show until it is read again. */
export const refreshLocal = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: feederKeys.local() });
