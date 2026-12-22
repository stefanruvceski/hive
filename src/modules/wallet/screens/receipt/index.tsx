import { router } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Alert, type FlatList, Linking, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Field, Group } from '@/components/ui/form-fields';
import { GlassButton } from '@/components/ui/glass-button';
import { GlassSurface } from '@/components/ui/glass-surface';
import { LoadingState } from '@/components/ui/loading-state';
import { OverflowMenu } from '@/components/ui/overflow-menu';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SaveButton } from '@/components/ui/save-button';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { baseCurrency } from '@/utils/amount';
import { handOver, shareableItems } from '@/utils/expense-draft';
import { goBack } from '@/utils/navigation';
import type { SwipeSide } from '@/utils/swipe';

import { ItemRow } from './item-row';
import { KeepUntil } from './keep-until';
import { OwnerEditor, useOwnerEditor } from './owner-editor';
import { rememberDeletedReceipt } from '../../data/deleted-receipt';
import { useShopGroups } from '../../data/price-queries';
import {
  type Receipt,
  type ReceiptItem,
  useDeleteReceipt,
  useEditReceiptNote,
  useReceipt,
  useRestoreReceiptItems,
  useRetryReceipt,
} from '../../data/receipt-queries';
import type { AliasGroup } from '../../domain/aliases';
import { itemsGap } from '../../domain/receipt-events';
import { countsAsSpending, kindLabel } from '../../domain/receipt-kind';
import { formatAmount, receiptDate } from '../../domain/receipt-stats';
import { syncMessage } from '../../domain/receipt-sync';
import { shopOf } from '../../domain/shop-brands';
import { FullScreenCode } from '../components/barcode-view';
import { WalletList, WalletScreen } from '../components/wallet-screen';

const noGroups: readonly AliasGroup[] = [];
const noItems: readonly ReceiptItem[] = [];

/** One receipt with all its items; the owner, item prices and quantities can be corrected. */
export function WalletReceiptScreen({ id }: { id: string }) {
  const { data, error, isError, refetch } = useReceipt(id);

  if (data) return <ReceiptView receipt={data} />;
  return (
    <WalletScreen id="wallet-receipt" title="Receipt">
      {isError ? (
        <ErrorState error={error} onRetry={() => void refetch()} testID="wallet-receipt-error" />
      ) : data === null ? (
        <EmptyState title="Receipt not found" testID="wallet-receipt-missing" />
      ) : (
        <LoadingState testID="wallet-receipt-loading" />
      )}
    </WalletScreen>
  );
}

/** The note as typed; saved when the field is left, and when the screen is left with it open. */
function useNote(receipt: Receipt) {
  const save = useEditReceiptNote();
  const [note, setNote] = useState(receipt.note);
  const saveNote = () => {
    if (note.trim() !== receipt.note) save.mutate({ id: receipt.id, note });
  };
  const onLeave = useEffectEvent(saveNote);
  useEffect(() => () => onLeave(), []);
  return { note, setNote, saveNote, failed: save.isError };
}

function ReceiptView({ receipt }: { receipt: Receipt }) {
  const groups = useShopGroups().data ?? noGroups;
  const { note, setNote, saveNote, failed: noteFailed } = useNote(receipt);
  const retry = useRetryReceipt();
  const remove = useDeleteReceipt();
  const restore = useRestoreReceiptItems();
  const owner = useOwnerEditor(receipt);
  const [printed, setPrinted] = useState(false);
  const [showsQr, setShowsQr] = useState(false);
  const [openItem, setOpenItem] = useState<{ id: string; side: SwipeSide } | null>(null);
  const list = useRef<FlatList<ReceiptItem>>(null);
  const company = shopOf(receipt, groups)[1];
  const shopPib = receipt.tin?.trim() || null;
  const read = receipt.status === 'ok';
  const gap = itemsGap(receipt.total, receipt.items);
  const badge = kindLabel(receipt.kind);
  const retried = retry.data ? syncMessage(retry.data) : null;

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

  const confirmRestore = () =>
    Alert.alert(
      'Restore the printed items?',
      'The items go back to how they are printed; what you corrected or deleted here is lost.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          style: 'destructive',
          onPress: () =>
            restore.mutate(receipt.id, {
              onSuccess: (found) => {
                if (!found) {
                  Alert.alert(
                    'Nothing to restore',
                    'The printed text of this receipt has no items.',
                  );
                }
              },
              onError: () => Alert.alert('Could not restore', 'Nothing was changed. Try again.'),
            }),
        },
      ],
    );

  const canSplit =
    read && !receipt.refund && countsAsSpending(receipt.kind) && (receipt.total ?? 0) > 0;
  const split = () => {
    const amountMinor = receipt.total ?? 0;
    const lines = receipt.items.map(({ name, total }) => ({ name, amountMinor: total }));
    const from = handOver({
      title: company,
      date: receiptDate(receipt),
      amountMinor,
      currency: baseCurrency,
      items: shareableItems(lines, amountMinor),
    });
    router.push({ pathname: '/split/expense', params: { from } });
  };

  const openAtTaxOffice = () =>
    void Linking.openURL(receipt.url).catch(() =>
      Alert.alert('Could not open', 'No browser on this phone could open the receipt.'),
    );

  const togglePrinted = () => {
    setPrinted((on) => !on);
    // It opens under the total, which may be scrolled away.
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const failed = noteFailed
    ? 'The note was not saved. Try again.'
    : owner.failed
      ? 'The owner was not saved. Try again.'
      : null;

  const header = (
    <>
      {read ? <OwnerEditor editor={owner} /> : null}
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
      {read && receipt.total !== null ? (
        <ThemedText type="title" selectable testID="wallet-receipt-total">
          {formatAmount(receipt.total)} RSD
        </ThemedText>
      ) : (
        <View style={styles.block} testID="wallet-receipt-status">
          <ThemedText>{receipt.status === 'failed' ? 'Failed' : 'Pending'}</ThemedText>
          <ThemedText type="hint">
            {receipt.error ?? 'Waiting for the tax office. Hive asks again by itself.'}
          </ThemedText>
          {retried ? (
            <ThemedText role="status" testID="wallet-receipt-retried">
              {retried}
            </ThemedText>
          ) : null}
          <PrimaryButton
            label="Try again"
            disabled={retry.isPending}
            onPress={() => retry.mutate(receipt.id)}
            testID="wallet-receipt-retry"
          />
        </View>
      )}
      {receipt.refund ? <ThemedText themeColor="danger">Refund</ThemedText> : null}
      {badge ? (
        <ThemedText testID="wallet-receipt-kind">
          {countsAsSpending(receipt.kind) ? badge : `${badge} · not counted as spending`}
        </ThemedText>
      ) : null}
      {printed ? (
        <PrintedReceipt receipt={receipt} shopPib={shopPib} />
      ) : receipt.items.length > 0 ? (
        <View style={styles.block}>
          <ThemedText type="listHeader" role="heading">
            Items
          </ThemedText>
          {gap !== 0 ? (
            <View testID="wallet-receipt-gap">
              <ThemedText type="hint">
                {`Items don't add up to the total: ${formatAmount(Math.abs(gap))} RSD ${gap > 0 ? 'less' : 'more'}.`}
              </ThemedText>
              {receipt.journal ? (
                <TextButton
                  label="Restore from printed receipt"
                  align="start"
                  disabled={restore.isPending}
                  onPress={confirmRestore}
                  testID="wallet-receipt-gap-restore"
                />
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </>
  );

  const footer = (
    <>
      <Group>
        <Field
          label="Note"
          value={note}
          onChangeText={setNote}
          onEndEditing={saveNote}
          multiline
          testID="wallet-receipt-note"
        />
      </Group>
      {read ? <KeepUntil receipt={receipt} /> : null}
    </>
  );

  return (
    <WalletScreen
      id="wallet-receipt"
      title={company}
      scrolls={false}
      error={failed}
      trailing={
        <>
          {read && owner.canSave ? (
            <SaveButton onPress={owner.save} testID="wallet-receipt-owner-save" />
          ) : null}
          {receipt.journal ? (
            <GlassButton
              icon={{ ios: 'doc.text', android: 'description', web: 'description' }}
              label={printed ? 'Hide printed' : 'See as printed'}
              onPress={togglePrinted}
              testID="wallet-receipt-printed-toggle"
            />
          ) : null}
          <OverflowMenu
            label="More actions"
            items={[
              ...(canSplit
                ? [
                    {
                      label: 'Split with someone',
                      icon: { ios: 'person.2', android: 'group', web: 'group' } as const,
                      onPress: split,
                      testID: 'wallet-receipt-split',
                    },
                  ]
                : []),
              {
                label: 'Show QR code',
                icon: { ios: 'qrcode', android: 'qr_code', web: 'qr_code' },
                onPress: () => setShowsQr(true),
                testID: 'wallet-receipt-qr',
              },
              {
                label: 'Open at the tax office',
                icon: { ios: 'safari', android: 'open_in_new', web: 'open_in_new' },
                onPress: openAtTaxOffice,
                testID: 'wallet-receipt-open',
              },
              ...(receipt.journal
                ? [
                    {
                      label: 'Restore printed items',
                      icon: {
                        ios: 'arrow.counterclockwise',
                        android: 'restore',
                        web: 'restore',
                      } as const,
                      onPress: confirmRestore,
                      testID: 'wallet-receipt-restore',
                    },
                  ]
                : []),
              {
                label: 'Delete',
                icon: { ios: 'trash', android: 'delete', web: 'delete' },
                destructive: true,
                onPress: confirmDelete,
                testID: 'wallet-receipt-delete',
              },
            ]}
            testID="wallet-receipt-menu"
          />
        </>
      }>
      <WalletList
        id="wallet-receipt"
        listRef={list}
        header={header}
        footer={footer}
        data={printed ? noItems : receipt.items}
        keyExtractor={(item) => item.id}
        renderItem={(item) => (
          <ItemRow
            receiptId={receipt.id}
            item={item}
            open={openItem?.id === item.id ? openItem.side : null}
            onOpenChange={(side) => setOpenItem(side ? { id: item.id, side } : null)}
          />
        )}
      />
      {showsQr ? (
        <FullScreenCode number={receipt.url} format="QR_CODE" onClose={() => setShowsQr(false)} />
      ) : null}
    </WalletScreen>
  );
}

/** What is kept but only shown on request: the shop's details and the text of the receipt. */
function PrintedReceipt({ receipt, shopPib }: { receipt: Receipt; shopPib: string | null }) {
  const details: [string, string | null][] = [
    ['Shop PIB', shopPib],
    ['Company', receipt.company],
    ['Address', [receipt.address, receipt.city].filter(Boolean).join(', ') || null],
    ['Invoice', receipt.invoiceNumber],
    ['Payment', receipt.payment],
  ];
  return (
    <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.printed}>
      {details.map(([label, value]) =>
        value ? (
          <View key={label} style={styles.detail}>
            <ThemedText type="footnote">{label}</ThemedText>
            <ThemedText selectable style={styles.value}>
              {value}
            </ThemedText>
          </View>
        ) : null,
      )}
      <ThemedText type="code" themeColor="text" selectable testID="wallet-receipt-printed">
        {receipt.journal}
      </ThemedText>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  block: { gap: Layout.labelGap },
  detail: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.three },
  value: { flex: 1, textAlign: 'right' },
  dateRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: Spacing.three,
  },
  printed: { padding: Spacing.three, gap: Spacing.two },
});
