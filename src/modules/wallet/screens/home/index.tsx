import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { GlassButton } from '@/components/ui/glass-button';
import { LoadingState } from '@/components/ui/loading-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TextButton } from '@/components/ui/text-button';
import { UndoBar } from '@/components/ui/undo-bar';
import { Wallpaper } from '@/components/ui/wallpaper';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useThemeName } from '@/hooks/use-theme';
import { useToday } from '@/hooks/use-today';
import { goBack } from '@/utils/navigation';
import { countLabel } from '@/utils/plural';
import { firstParam } from '@/utils/route-params';

import { ReceiptsTab } from './receipts-tab';
import { forgetDeletedCard, rememberDeletedCard, useDeletedCard } from '../../data/deleted-card';
import {
  forgetDeletedReceipt,
  rememberDeletedReceipt,
  useDeletedReceipt,
} from '../../data/deleted-receipt';
import { type WalletCard, useCards, useRestoreCard } from '../../data/queries';
import { useExportReceipts, useReceipts, useRestoreReceipt } from '../../data/receipt-queries';
import { readable } from '../../domain/barcodes';
import { cardLabels, cardLook, maskedNumber } from '../../domain/card-brands';
import { cardColor } from '../../domain/card-colors';
import { allReceipts, type ReceiptFilter } from '../../domain/receipt-export';
import { CardFace } from '../components/card-face';

const addCard = () => router.push('/wallet/card-new');

type Tab = 'cards' | 'receipts';
const tabs = [
  { value: 'cards', label: 'Cards' },
  { value: 'receipts', label: 'Receipts' },
] as const;

/** Wallet's entry screen: loyalty cards and fiscal receipts, under the same header as the detail screens. */
export function WalletHome() {
  const params = useLocalSearchParams();
  const [tab, setTab] = useState<Tab>(firstParam(params.tab) === 'receipts' ? 'receipts' : 'cards');
  // "scan=1" opens the camera at once (from a card: scan the loyalty card, then the receipt).
  const [scanning, setScanning] = useState(firstParam(params.scan) === '1');
  // The company whose receipts are shown (from the receipt screen); cleared with "Show all".
  const [pib, setPib] = useState<string | undefined>(firstParam(params.pib));
  const deletedCard = useDeletedCard();
  const deletedReceipt = useDeletedReceipt();
  const restoreCard = useRestoreCard();
  const restoreReceipt = useRestoreReceipt();
  const hasReceipts = (useReceipts().data?.length ?? 0) > 0;
  const today = useToday();
  // Shown and exported alike: the ZIP holds what the list shows.
  const [filter, setFilter] = useState<ReceiptFilter>(allReceipts);
  const exportReceipts = useExportReceipts(filter);
  const [exportMessage, setExportMessage] = useState<{ text: string; failed: boolean } | null>(
    null,
  );
  const startExport = () => {
    if (exportReceipts.isPending) return;
    setExportMessage(null);
    exportReceipts.mutate(today, {
      onSuccess: (saved) => {
        if (saved)
          setExportMessage({
            text: `Saved ${countLabel(saved.count, 'receipt')} to ${saved.folder}.`,
            failed: false,
          });
      },
      onError: () => setExportMessage({ text: 'Could not save the receipts.', failed: true }),
    });
  };
  return (
    <Wallpaper style={styles.container} testID="wallet-screen">
      <SafeAreaView edges={['top', 'right', 'left']} style={styles.container}>
        <View style={styles.tabs}>
          <ScreenHeader
            title="Wallet"
            onBack={() => goBack()}
            backTestID="wallet-back"
            titleTestID="wallet-title"
            trailing={
              tab === 'cards' ? (
                <GlassButton
                  icon={{ ios: 'plus', android: 'add', web: 'add' }}
                  label="Add card"
                  onPress={addCard}
                  testID="wallet-add"
                />
              ) : (
                <>
                  {hasReceipts ? (
                    <GlassButton
                      icon={{
                        ios: 'square.and.arrow.up',
                        android: 'ios_share',
                        web: 'ios_share',
                      }}
                      label="Export receipts"
                      onPress={startExport}
                      disabled={exportReceipts.isPending}
                      testID="wallet-receipt-export"
                    />
                  ) : null}
                  <GlassButton
                    icon={{
                      ios: 'qrcode.viewfinder',
                      android: 'qr_code_scanner',
                      web: 'qr_code_scanner',
                    }}
                    label="Scan receipt"
                    onPress={() => setScanning((on) => !on)}
                    testID="wallet-receipt-scan"
                  />
                </>
              )
            }
          />
          <SegmentedControl
            label="Wallet"
            options={tabs}
            value={tab}
            onChange={setTab}
            testID="wallet-tab"
          />
          {exportReceipts.progress ? (
            <View style={styles.progress}>
              <ThemedText role="status" style={styles.fill} testID="wallet-export-progress">
                {`Saving ${exportReceipts.progress.done} of ${exportReceipts.progress.total}`}
              </ThemedText>
              <TextButton
                label="Cancel"
                onPress={exportReceipts.cancel}
                testID="wallet-export-cancel"
              />
            </View>
          ) : null}
          {tab === 'receipts' && exportMessage ? (
            <ThemedText
              role={exportMessage.failed ? 'alert' : 'status'}
              themeColor={exportMessage.failed ? 'danger' : 'textSecondary'}
              testID="wallet-export-message">
              {exportMessage.text}
            </ThemedText>
          ) : null}
        </View>
        {tab === 'cards' ? (
          <WalletContent />
        ) : (
          <ReceiptsTab
            scanning={scanning}
            onScanningChange={setScanning}
            filter={filter}
            onFilterChange={setFilter}
            pib={pib}
            onClearPib={() => setPib(undefined)}
          />
        )}
      </SafeAreaView>
      {/* One bar at a time; the next deleted thing gets its turn after this one. */}
      {deletedCard ? (
        <UndoBar
          key={deletedCard.id}
          message={`${deletedCard.name} deleted`}
          onUndo={() => {
            restoreCard.mutate(deletedCard);
            forgetDeletedCard();
          }}
          onDismiss={() => rememberDeletedCard(null)}
          idPrefix="wallet"
        />
      ) : deletedReceipt ? (
        <UndoBar
          key={deletedReceipt.id}
          message="Receipt deleted"
          onUndo={() => {
            restoreReceipt.mutate(deletedReceipt);
            forgetDeletedReceipt();
          }}
          onDismiss={() => rememberDeletedReceipt(null)}
          idPrefix="wallet"
        />
      ) : null}
    </Wallpaper>
  );
}

// Four states, data first: cached data stays visible if a refetch fails (07 §1, 14 §3).
function WalletContent() {
  const { data, error, isError, refetch } = useCards();
  const insets = useSafeAreaInsets();

  if (data) {
    if (data.length === 0) {
      return (
        <EmptyState
          title="No cards yet"
          description="Keep your loyalty cards here and show their barcode at the till."
          action={<PrimaryButton label="Add card" onPress={addCard} testID="wallet-empty-add" />}
          testID="wallet-empty"
        />
      );
    }
    const labels = cardLabels(data);
    const lone = data.length % 2 === 1 ? data.length - 1 : -1;
    return (
      <FlatList
        data={data}
        keyExtractor={keyExtractor}
        renderItem={({ item, index }) => (
          <>
            <CardTile card={item} label={labels.get(item.id)} />
            {/* The last one alone in its row keeps the size of the others. */}
            {index === lone ? <View style={styles.tile} /> : null}
          </>
        )}
        numColumns={2}
        columnWrapperStyle={styles.columns}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + Spacing.five }]}
        testID="wallet-list"
      />
    );
  }
  if (isError) {
    return <ErrorState error={error} onRetry={() => void refetch()} testID="wallet-error" />;
  }
  return <LoadingState testID="wallet-loading" />;
}

const keyExtractor = (item: WalletCard) => item.id;

function CardTile({ card, label }: { card: WalletCard; label?: string }) {
  const scheme = useThemeName();
  return (
    <Pressable
      role="button"
      aria-label={card.pinned ? `${card.name}, pinned` : card.name}
      testID={`wallet-card-${card.id}`}
      style={styles.tile}
      onPress={() => router.push({ pathname: '/wallet/card/[id]', params: { id: card.id } })}>
      <CardFace
        look={cardLook(card.name, cardColor(card.color, scheme))}
        name={card.name}
        label={label}
        detail={`${card.pinned ? '★ ' : ''}${readable(card.number) ? maskedNumber(card.number) : ''}`.trim()}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  fill: { flex: 1 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  tabs: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
    gap: Layout.sectionGap,
  },
  list: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    padding: Spacing.four,
    gap: Spacing.two,
  },
  columns: { gap: Spacing.two },
  tile: { flex: 1 },
});
