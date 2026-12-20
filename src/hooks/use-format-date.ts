import { useSyncExternalStore } from 'react';

import { type DateFormat, defaultAppSettings, formatDateExample } from '@/utils/app-settings';

// The chosen date format, kept outside React Query so every screen can read it without a query
// (and screen tests need no QueryClient). AppearanceGate sets it from the saved settings.
let current: DateFormat = defaultAppSettings.dateFormat;
const listeners = new Set<() => void>();

export function setAppDateFormat(format: DateFormat) {
  if (format === current) return;
  current = format;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const read = () => current;

/**
 * A stored `YYYY-MM-DD` (optionally with `THH:mm…`) written in the user's date format, read in
 * local time; anything else is shown as it is.
 */
export function formatStoredDate(format: DateFormat, stored: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(stored);
  if (!match) return stored;
  const [, y, m, d, hh, mm] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  if (Number.isNaN(date.getTime()) || date.getDate() !== Number(d)) return stored;
  const day = formatDateExample(format, date);
  return hh === undefined ? day : `${day} ${hh}:${mm}`;
}

/** Formats stored dates in the format chosen in Settings. */
export function useFormatDate() {
  const format = useSyncExternalStore(subscribe, read, read);
  return (stored: string) => formatStoredDate(format, stored);
}
