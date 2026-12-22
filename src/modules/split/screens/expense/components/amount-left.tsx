import { ThemedText } from '@/components/themed-text';
import { formatExact } from '@/utils/amount';

/** What is still to give out of an amount, or how much it is over; nothing when it adds up. */
export function AmountLeft({
  left,
  currency,
  testID,
}: {
  left: number;
  currency: string;
  testID: string;
}) {
  if (left === 0) return null;
  return (
    <ThemedText type="footnote" themeColor={left < 0 ? 'danger' : 'textSecondary'} testID={testID}>
      {left > 0
        ? `${formatExact(left, currency)} left to assign`
        : `${formatExact(-left, currency)} too much`}
    </ThemedText>
  );
}
