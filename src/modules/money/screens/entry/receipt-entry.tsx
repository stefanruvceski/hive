import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { KeyValueRow } from '@/components/ui/key-value-row';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';
import { formatExact } from '@/utils/amount';

import type { Entry } from '../../data/queries';
import { receiptIdOf } from '../../domain/receipt-entries';
import { MoneyScreen } from '../components/money-screen';

type Props = {
  entry: Entry;
  /** Shown as a row; null when `children` lets the user choose it. */
  category: string | null;
  trailing?: ReactNode;
  error?: string | null;
  children?: ReactNode;
};

/** An entry made from a Wallet receipt: its amount, day and shop follow the receipt. */
export function ReceiptEntry({ entry, category, trailing, error, children }: Props) {
  const formatDate = useFormatDate();
  const receiptId = receiptIdOf(entry.sourceRef);
  return (
    <MoneyScreen id="money-entry" title="Receipt item" trailing={trailing} error={error}>
      <ThemedText themeColor="textSecondary" style={styles.note} testID="money-entry-readonly">
        Made from a Wallet receipt. Change it in Wallet and it follows; only its category is set
        here.
      </ThemedText>
      {entry.itemName ? <KeyValueRow label="Item" value={entry.itemName} /> : null}
      <KeyValueRow label="Amount" value={formatExact(entry.amountMinor, entry.currency)} />
      <KeyValueRow label="Date" value={formatDate(entry.date)} />
      <KeyValueRow label="Shop" value={entry.note} />
      {category ? <KeyValueRow label="Category" value={category} /> : null}
      {children}
      {receiptId ? (
        <PrimaryButton
          label="Open receipt"
          onPress={() =>
            router.push({ pathname: '/wallet/receipt/[id]', params: { id: receiptId } })
          }
          testID="money-entry-open-receipt"
        />
      ) : null}
    </MoneyScreen>
  );
}

const styles = StyleSheet.create({ note: { marginBottom: Spacing.two } });
