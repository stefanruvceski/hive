import { useEffect, useEffectEvent, useRef } from 'react';

import { useBooxAccount } from '../data/account-queries';
import { type ListKind, useSyncList } from '../data/list-queries';

/** Several quick changes go to BOOX together. */
const SOON_MS = 1500;

export type ListSync = {
  isConnected: boolean;
  isSyncing: boolean;
  /** Why the last try did not work; null while one is going on. */
  error: Error | null;
  now: () => void;
  /** After a change. A try that fails is not repeated by itself. */
  soon: () => void;
};

/** Keeps a list in step with BOOX: when it is opened, and a moment after each change. */
export function useListSync(kind: ListKind): ListSync {
  const isConnected = Boolean(useBooxAccount().data);
  const { mutate, isPending, error } = useSyncList(kind);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const now = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (isConnected) mutate();
  };
  const onOpen = useEffectEvent(now);
  /** A change made just before leaving still goes out. */
  const onLeave = useEffectEvent(() => {
    if (timer.current) now();
  });
  useEffect(() => {
    if (isConnected) onOpen();
  }, [isConnected]);
  useEffect(() => () => onLeave(), []);

  return {
    isConnected,
    isSyncing: isPending,
    error: isPending ? null : error,
    now,
    soon: () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(now, SOON_MS);
    },
  };
}
