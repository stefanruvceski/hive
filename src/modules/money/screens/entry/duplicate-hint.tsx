import { ThemedText } from '@/components/themed-text';

import { useEntries } from '../../data/queries';
import type { Space } from '../../data/schema';
import { likelyDuplicates } from '../../domain/receipt-groups';

type Props = {
  amountRsdMinor: number;
  date: string;
  space: Space;
  businessId: string | null;
};

/** Says when a scanned receipt of the same day already has the amount being typed. */
export function DuplicateHint({ amountRsdMinor, date, space, businessId }: Props) {
  const sameDay = useEntries({ from: date, to: date });
  const typed = {
    id: 'typed',
    kind: 'expense' as const,
    space,
    businessId,
    amountRsdMinor,
    date,
    categoryId: null,
    createdAt: '',
    note: '',
    sourceRef: null,
  };
  const shop = likelyDuplicates([...(sameDay.data ?? []), typed]).get(typed.id);
  if (shop === undefined) return null;
  return (
    <ThemedText type="footnote" themeColor="danger" testID="money-entry-duplicate">
      {`A scanned receipt from ${shop} has the same amount on this day. It is in Money already.`}
    </ThemedText>
  );
}
