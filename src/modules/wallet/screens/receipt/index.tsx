import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { GlassButton } from '@/components/ui/glass-button';
import { GlassSurface } from '@/components/ui/glass-surface';
import { LoadingState } from '@/components/ui/loading-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SaveButton } from '@/components/ui/save-button';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { goBack } from '@/utils/navigation';
import type { SwipeSide } from '@/utils/swipe';

import { ItemRow } from './item-row';
import { OwnerEditor, useOwnerEditor } from './owner-editor';
import { rememberDeletedReceipt } from '../../data/deleted-receipt';
import { useShopGroups } from '../../data/price-queries';
import {
  type Receipt,
  useDeleteReceipt,
  useEditReceiptNote,
  useReceipt,
  useRetryReceipt,
} from '../../data/receipt-queries';
import { formatAmount, receiptDate } from '../../domain/receipt-stats';
import { shopOf } from '../../domain/shop-brands';
import { Field } from '../components/form';
import { TextButton } from '../components/text-button';
import { WalletScreen } from '../components/wallet-screen';

/** One receipt with all its items; the owner, item prices and quantities can be corrected. */
export function WalletReceiptScreen({ id }: { id: string }) {
  const { data, error, isError, refetch } = useReceipt(id);

  if (data) return <ReceiptView receipt={data} />;
  if (isError) {
    return (
      <ErrorState error={error} onRetry={() => void refetch()} testID="wallet-receipt-error" />
    );
  }
  if (data === null)
    return <EmptyState title="Receipt not found" testID="wallet-receipt-missing" />;
  return <LoadingState testID="wallet-receipt-loading" />;
}

function ReceiptView({ receipt }: { receipt: Receipt }) {
  const theme = useTheme();
  const groups = useShopGroups().data ?? [];
  const saveNote = useEditReceiptNote();
  const retry = useRetryReceipt();
  const remove = useDeleteReceipt();
  const owner = useOwnerEditor(receipt);
  const [note, setNote] = useState(receipt.note);
  const [printed, setPrinted] = useState(false);
  const [openItem, setOpenItem] = useState<{ id: string; side: SwipeSide } | null>(null);
  const company = shopOf(receipt, groups)[1];
  const shopPib = receipt.tin?.trim() || null;

  const confirmDelete = () =>
    Alert.alert('Delete this receipt?', 'You can undo this right after.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          remove.mutate(receipt.id, {
            onSuccess: (row) => {
              rememberDeletedReceipt(row);
              goBack();
            },
            onError: () => Alert.alert('Could not delete', 'Nothing was removed. Try again.'),
          }),
      },
    ]);

  // Kept and stored, but only shown under "see as printed".
  const printedDetails: [string, string | null][] = [
    ['Shop PIB', shopPib],
    ['Company', receipt.company],
    ['Address', [receipt.address, receipt.city].filter(Boolean).join(', ') || null],
    ['Invoice', receipt.invoiceNumber],
    ['Payment', receipt.payment],
  ];

  return (
    <WalletScreen
      id="wallet-receipt"
      title={company}
      trailing={
        <>
          {receipt.status === 'ok' && owner.canSave ? (
            <SaveButton onPress={owner.save} testID="wallet-receipt-owner-save" />
          ) : null}
          {receipt.journal ? (
            <GlassButton
              icon={{ ios: 'doc.text', android: 'description', web: 'description' }}
              label={printed ? 'Hide printed' : 'See as printed'}
              onPress={() => setPrinted((on) => !on)}
              testID="wallet-receipt-printed-toggle"
            />
          ) : null}
          <GlassButton
            icon={{ ios: 'trash', android: 'delete', web: 'delete' }}
            label="Delete"
            onPress={confirmDelete}
            testID="wallet-receipt-delete"
          />
        </>
      }>
      {receipt.status === 'ok' ? <OwnerEditor editor={owner} /> : null}
      <View style={styles.dateRow}>
        <ThemedText type="footnote" testID="wallet-receipt-date">
          {receipt.time ? receipt.time.replace('T', ' ').slice(0, 16) : receiptDate(receipt)}
        </ThemedText>
        {shopPib ? (
          <TextButton
            label={`All receipts of ${company}`}
            onPress={() =>
              router.push({ pathname: '/wallet', params: { tab: 'receipts', pib: shopPib } })
            }
            testID="wallet-receipt-company"
          />
        ) : null}
      </View>
      {receipt.status === 'ok' && receipt.total !== null ? (
        <ThemedText type="title" testID="wallet-receipt-total">
          {formatAmount(receipt.total)} RSD
        </ThemedText>
      ) : (
        <View style={styles.block} testID="wallet-receipt-status">
          <ThemedText>{receipt.status === 'failed' ? 'Failed' : 'Pending'}</ThemedText>
          <ThemedText type="hint">
            {receipt.error ?? 'Waiting for the tax office. Pull down on the list to try again.'}
          </ThemedText>
          <PrimaryButton
            label="Try again"
            disabled={retry.isPending}
            onPress={() => retry.mutate(receipt.id)}
            testID="wallet-receipt-retry"
          />
        </View>
      )}
      {receipt.refund ? <ThemedText themeColor="danger">Refund</ThemedText> : null}
      {receipt.items.length > 0 ? (
        <View style={styles.block}>
          <ThemedText type="listHeader" role="heading">
            Items
          </ThemedText>
          {receipt.items.map((item) => (
            <ItemRow
              key={item.id}
              receiptId={receipt.id}
              item={item}
              open={openItem?.id === item.id ? openItem.side : null}
              onOpenChange={(side) => setOpenItem(side ? { id: item.id, side } : null)}
            />
          ))}
        </View>
      ) : null}
      <Field
        label="Note"
        value={note}
        onChangeText={setNote}
        onEndEditing={() => saveNote.mutate({ id: receipt.id, note })}
        testID="wallet-receipt-note"
      />
      {printed && receipt.journal ? (
        <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.printed}>
          {printedDetails.map(([label, value]) =>
            value ? (
              <View key={label} style={styles.detail}>
                <ThemedText type="footnote">{label}</ThemedText>
                <ThemedText style={styles.value}>{value}</ThemedText>
              </View>
            ) : null,
          )}
          <ThemedText type="code" style={{ color: theme.text }} testID="wallet-receipt-printed">
            {receipt.journal}
          </ThemedText>
        </GlassSurface>
      ) : null}
    </WalletScreen>
  );
}

const styles = StyleSheet.create({
  block: { gap: Layout.labelGap },
  detail: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.three },
  value: { flex: 1, textAlign: 'right' },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  printed: { padding: Spacing.three, gap: Spacing.two },
});
