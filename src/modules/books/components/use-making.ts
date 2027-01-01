import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import type { Making } from '@/utils/breathe';

type Callbacks = { onSuccess: (id: string) => void; onError: () => void; onSettled: () => void };

/**
 * Makes a book with progress and Cancel, then opens the way to send it. `making` is how far the book is,
 * null when none is being made; leaving the screen stops it.
 */
export function useMaking<T>(mutate: (input: T & Making, callbacks: Callbacks) => void) {
  const focused = useIsFocused();
  const busy = useRef(false);
  const stop = useRef<AbortController | null>(null);
  const [making, setMaking] = useState<number | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => {
    // The Send screen opens over this one: a tap meanwhile would make a second book.
    if (focused) busy.current = false;
  }, [focused]);
  const make = (input: T) => {
    if (busy.current) return;
    busy.current = true;
    const { signal } = (stop.current = new AbortController());
    setMaking(0);
    mutate(
      { ...input, signal, onProgress: setMaking },
      {
        // Not in place of this screen: another book of the same kind is one tap away.
        onSuccess: (id) => router.push({ pathname: '/books/send/[id]', params: { id } }),
        onError: () => {
          busy.current = false;
        },
        onSettled: () => setMaking(null),
      },
    );
  };
  return { making, make, cancel: () => stop.current?.abort() };
}
