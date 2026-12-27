import { problemText } from './errors';
import { papers } from './papers';
import type { LiveStatus } from '../data/queries';

/** One line about the printer: what it does, or what it needs. */
export function printerStatusText(status: LiveStatus | undefined): string {
  if (!status) return 'Checking…';
  switch (status.state) {
    case 'unreachable':
      return 'Not reachable. Is it on, and on the same Wi-Fi?';
    case 'stopped':
      return problemText[status.problem ?? 'other'];
    case 'printing':
      return status.problem ? problemText[status.problem] : 'Printing';
    case 'ready':
      if (status.problem) return problemText[status.problem];
      return status.paper ? `Ready · ${papers[status.paper].label}` : 'Ready';
  }
}
