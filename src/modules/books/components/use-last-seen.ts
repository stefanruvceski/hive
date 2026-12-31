import { useState } from 'react';

/** Keeps showing `value` after it is gone: a page that closes after a delete must not flash "gone". */
export function useLastSeen<T>(value: T | null | undefined): T | null {
  const [last, setLast] = useState<T | null>(value ?? null);
  if (value && value !== last) setLast(value);
  return value ?? last;
}
