import type { ThemeColor } from '@/constants/theme';
import { formatExact } from '@/utils/amount';

type Line = { value: string; valueNote?: string; valueColor: ThemeColor };

/** One balance on a row: the amount, which way it goes and its color. */
export function balanceLine(
  amount: number,
  currency: string,
  [theyOwe, iOwe]: readonly [string, string],
): Line {
  if (amount === 0) return { value: 'Settled', valueColor: 'textTertiary' };
  return {
    value: formatExact(Math.abs(amount), currency),
    valueNote: amount > 0 ? theyOwe : iOwe,
    valueColor: amount > 0 ? 'accentText' : 'danger',
  };
}

/**
 * Where I stand with one person in every currency. When some of it goes each way, every amount
 * says which: "500 RSD" and "20 EUR" side by side would read as one debt.
 */
export function personLine(byCurrency: ReadonlyMap<string, number>): Line {
  const open = [...byCurrency].filter(([, v]) => v !== 0);
  const [first] = open;
  if (!first) return { value: 'Settled', valueColor: 'textTertiary' };
  const sameWay = open.every(([, v]) => v > 0 === first[1] > 0);
  if (!sameWay) {
    return {
      value: open
        .map(
          ([currency, v]) =>
            `${v > 0 ? 'owes you' : 'you owe'} ${formatExact(Math.abs(v), currency)}`,
        )
        .join('\n'),
      valueColor: 'text',
    };
  }
  return {
    value: open.map(([currency, v]) => formatExact(Math.abs(v), currency)).join(' + '),
    valueNote: first[1] > 0 ? 'owes you' : 'you owe',
    valueColor: first[1] > 0 ? 'accentText' : 'danger',
  };
}
