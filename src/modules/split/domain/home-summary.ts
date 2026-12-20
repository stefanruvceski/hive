// Pure Split logic for Home's Today widget. Tested in home-summary.test.ts.

import { formatExact } from '@/utils/amount';
import type { HomeSummary } from '@/utils/home-summary';

import type { Totals } from './overview';

const join = (m: ReadonlyMap<string, number>) =>
  [...m].map(([currency, v]) => formatExact(v, currency)).join(' + ');

/** "You are owed …" / "You owe …" over every live group, or a nudge when there is nothing yet. */
export function splitHomeSummary(totals: Totals | null, groups: number): HomeSummary {
  if (!totals || groups === 0) {
    return {
      kind: 'message',
      caption: 'Shared costs',
      headline: 'Nothing shared yet',
      body: 'Add who you share costs with',
      label: 'Nothing shared yet',
    };
  }
  const owed = join(totals.owed);
  const owe = join(totals.owe);
  const headline = owed ? `You are owed ${owed}` : owe ? `You owe ${owe}` : 'All settled up';
  const body = owed && owe ? `You owe ${owe}` : groups === 1 ? 'In 1 group' : `In ${groups} groups`;
  return {
    kind: 'message',
    caption: 'Shared costs',
    headline,
    body,
    label: `${headline}. ${body}`,
  };
}
