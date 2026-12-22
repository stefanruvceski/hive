// "Report a problem": the text the user looks at and sends wherever they like. Pure, tested directly.
import type { AppInfo } from '@/lib/app-info';
import type { LoggedError } from '@/lib/error-log';
import { toIsoDate } from '@/utils/format-date';

/** Enough to see what kept happening; the whole log would not fit in a message. */
const MAX_ERRORS = 40;

const stamp = (at: number) => {
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${toIsoDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

export function problemReport(
  info: AppInfo,
  phone: { os: string; version: string | number },
  errors: readonly Pick<LoggedError, 'at' | 'source' | 'message'>[],
): string {
  const shown = errors.slice(0, MAX_ERRORS);
  return [
    'Hive problem report',
    '',
    'What happened: ',
    '',
    `Version: ${info.version} (${info.variant})`,
    `Runtime: ${info.runtimeVersion}`,
    `Update: ${info.isEmbeddedLaunch ? 'embedded' : info.updateId} on ${info.updateChannel}`,
    `Phone: ${phone.os} ${phone.version}`,
    '',
    shown.length === 0 ? 'No errors were noted.' : `Last errors (${shown.length}):`,
    ...shown.map(({ at, source, message }) => `${stamp(at)} [${source}] ${message}`),
  ].join('\n');
}
