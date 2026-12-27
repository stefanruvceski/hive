import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Chips, Field, Group } from '@/components/ui/form-fields';
import { GlassSurface } from '@/components/ui/glass-surface';
import { LoadingState } from '@/components/ui/loading-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SearchField } from '@/components/ui/search-field';
import { TextButton } from '@/components/ui/text-button';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useBusinesses } from '@/hooks/use-businesses';
import { useToday } from '@/hooks/use-today';
import { countLabel } from '@/utils/plural';

import { useShopGroups } from '../../data/price-queries';
import {
  type ReceiptListItem,
  useAddReceipt,
  useLeaveOut,
  useMiscounted,
  useReceipts,
  useSyncReceipts,
} from '../../data/receipt-queries';
import type { AliasGroup } from '../../domain/aliases';
import {
  allReceipts,
  filterReceipts,
  type ReceiptFilter,
  type ReceiptPeriod,
} from '../../domain/receipt-export';
import { countsAsSpending, kindLabel } from '../../domain/receipt-kind';
import {
  byMonth,
  formatAmount,
  receiptDate,
  searchReceipts,
  totalOf,
} from '../../domain/receipt-stats';
import { syncMessage } from '../../domain/receipt-sync';
import { shopOf } from '../../domain/shop-brands';
import { CardScanner } from '../components/card-scanner';
import { usePhotoScan } from '../components/use-photo-scan';
import { rowLines, useStackedRow } from '../components/use-stacked-row';

type Row =
  { kind: 'month'; month: string; total: number } | { kind: 'receipt'; receipt: ReceiptListItem };

// One and the same list while the hand merges load: the search keeps its prepared texts per list.
const noGroups: readonly AliasGroup[] = [];
const receiptQr = ['qr'] as const;

const monthNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const monthLabel = (month: string) =>
  `${monthNames[Number(month.slice(5, 7)) - 1] ?? month} ${month.slice(0, 4)}`;

function rowsOf(receipts: readonly ReceiptListItem[]): Row[] {
  return byMonth(receipts).flatMap(({ month, receipts: inMonth }) => [
    { kind: 'month' as const, month, total: totalOf(inMonth) },
    ...inMonth.map((receipt) => ({ kind: 'receipt' as const, receipt })),
  ]);
}

const periods: readonly { value: ReceiptPeriod; label: string }[] = [
  { value: 'all', label: 'Any date' },
  { value: 'month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'year', label: 'This year' },
  { value: 'last-year', label: 'Last year' },
];

type TabProps = {
  /** The camera is open (the scan button is in the screen header). */
  scanning?: boolean;
  onScanningChange?: (scanning: boolean) => void;
  /** Whose receipts and from when; the export in the header takes the same ones. */
  filter?: ReceiptFilter;
  onFilterChange?: (filter: ReceiptFilter) => void;
  /** Only the receipts of the company with this shop PIB. */
  pib?: string;
  onClearPib?: () => void;
};

type Message = { text: string; failed: boolean };

/** The Receipts tab: search, filter and open receipts; the scan button is in the header. */
export function ReceiptsTab({
  scanning = false,
  onScanningChange,
  filter = allReceipts,
  onFilterChange,
  pib,
  onClearPib,
}: TabProps) {
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { data, error, isError, refetch } = useReceipts();
  const groups = useShopGroups().data ?? noGroups;
  const businesses = useBusinesses().data;
  const { refresh, isRefreshing } = useSyncReceipts();
  const add = useAddReceipt();
  const miscounted = useMiscounted().data;
  const leaveOut = useLeaveOut();
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [filtering, setFiltering] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const first = pib ? data?.find((r) => r.tin?.trim() === pib) : undefined;
  // The company's name, not its PIB: that is what the user clicked through from.
  const companyName = first ? shopOf(first, groups)[1] : pib;
  const say = (text: string | null, failed = false) => setMessage(text ? { text, failed } : null);

  const addText = (text: string) => {
    setMessage(null);
    add.mutate(text, {
      onSuccess: ({ id, duplicate, sync }) => {
        setLink(null);
        if (duplicate) {
          say('This receipt is already saved.');
          router.push({ pathname: '/wallet/receipt/[id]', params: { id } });
        } else if (sync) {
          say(syncMessage(sync), sync === 'failed');
        }
      },
      onError: (e) => say(e.message, true),
    });
  };

  const photo = usePhotoScan({
    barcodeTypes: receiptQr,
    onScanned: ({ data: text }) => addText(text),
    onProblem: (text) => say(text, true),
  });

  const pull = async () => {
    setMessage(null);
    const done = await refresh();
    if (!done) return;
    if (done.offline > 0) say(syncMessage('offline'));
    else if (done.busy > 0) say(syncMessage('busy'));
  };

  const owners = [
    { value: 'all', label: 'Everyone' },
    { value: 'personal', label: 'Personal' },
    ...(businesses ?? []).map((b) => ({ value: b.pib, label: b.name })),
  ];
  const active = [
    filter.period === 'all' ? null : periods.find((p) => p.value === filter.period)?.label,
    filter.owner === 'all' ? null : owners.find((o) => o.value === filter.owner)?.label,
  ].filter(Boolean);

  const controls = (
    <View style={styles.header}>
      {miscounted && miscounted.length > 0 ? (
        <Group>
          <View style={styles.notice} testID="wallet-miscounted">
            <ThemedText>
              {`${countLabel(miscounted.length, 'saved receipt')} printed as proforma, copy or training still counted as spending.`}
            </ThemedText>
            <ThemedText type="hint">
              Leaving them out keeps the receipts here and removes their entries from Money.
            </ThemedText>
            <TextButton
              label="Leave them out"
              disabled={leaveOut.isPending}
              onPress={() => leaveOut.mutate(miscounted)}
              testID="wallet-miscounted-leave-out"
            />
          </View>
        </Group>
      ) : null}
      {pib ? (
        <TextButton
          label={`Receipts of ${companyName} · Show all`}
          onPress={() => onClearPib?.()}
          testID="wallet-receipts-company-filter"
        />
      ) : null}
      <SearchField
        label="Search receipts"
        placeholder="Search shop, item or note"
        value={query}
        onChangeText={setQuery}
        testID="wallet-receipt-search"
      />
      <View style={styles.actions}>
        <TextButton
          label={active.length > 0 ? `Filter: ${active.join(', ')}` : 'Filter'}
          onPress={() => setFiltering((on) => !on)}
          testID="wallet-receipts-filter"
        />
        <TextButton
          label="Paste a link"
          onPress={() => setLink((text) => (text === null ? '' : null))}
          testID="wallet-receipt-paste"
        />
        <TextButton
          label="Add from a photo"
          disabled={photo.busy}
          onPress={() => {
            setMessage(null);
            photo.pick();
          }}
          testID="wallet-receipt-photo"
        />
        <TextButton
          label="Prices by shop"
          onPress={() => router.push('/wallet/prices')}
          testID="wallet-open-prices"
        />
        <TextButton
          label="Running low"
          onPress={() => router.push('/wallet/running-low')}
          testID="wallet-open-running-low"
        />
      </View>
      {filtering ? (
        <Group>
          <Chips
            label="Period"
            options={periods}
            value={filter.period}
            onChange={(period) => onFilterChange?.({ ...filter, period })}
            idPrefix="wallet-receipts-period"
          />
          <Chips
            label="Belongs to"
            options={owners}
            value={filter.owner}
            onChange={(owner) => onFilterChange?.({ ...filter, owner })}
            idPrefix="wallet-receipts-owner"
          />
        </Group>
      ) : null}
      {link !== null ? (
        <Group>
          <Field
            label="Link from the receipt's QR code"
            value={link}
            onChangeText={setLink}
            placeholder="https://suf.purs.gov.rs/v/?vl=…"
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            maxLength={2000}
            testID="wallet-receipt-link"
          />
          <PrimaryButton
            label="Add receipt"
            size="compact"
            disabled={link.trim() === '' || add.isPending}
            onPress={() => addText(link)}
            testID="wallet-receipt-link-add"
          />
        </Group>
      ) : null}
    </View>
  );

  const body = () => {
    if (data) {
      if (data.length === 0) {
        return (
          <EmptyState
            title="No receipts yet"
            description="Scan the QR code on a Serbian fiscal receipt and keep it with all its items."
            action={controls}
            testID="wallet-receipts-empty"
          />
        );
      }
      const ofCompany = pib ? data.filter((r) => r.tin?.trim() === pib) : data;
      const shown = filterReceipts(searchReceipts(ofCompany, query, groups), filter, today);
      return (
        <FlatList
          data={rowsOf(shown)}
          keyExtractor={keyOf}
          renderItem={({ item }) =>
            item.kind === 'month' ? (
              <MonthRow month={item.month} total={item.total} />
            ) : (
              <ReceiptRow receipt={item.receipt} groups={groups} />
            )
          }
          ListHeaderComponent={controls}
          ListEmptyComponent={
            <ThemedText type="hint" testID="wallet-receipts-none">
              No receipts match.
            </ThemedText>
          }
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={() => void pull()} />
          }
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + Spacing.five }]}
          testID="wallet-receipts-list"
        />
      );
    }
    if (isError) {
      return (
        <ErrorState error={error} onRetry={() => void refetch()} testID="wallet-receipts-error" />
      );
    }
    return <LoadingState testID="wallet-receipts-loading" />;
  };

  return (
    <View style={styles.fill}>
      {scanning ? (
        <CardScanner
          barcodeTypes={receiptQr}
          closeLabel="Cancel"
          hint="Point the camera at the QR code on the receipt."
          onScanned={(text) => {
            onScanningChange?.(false);
            addText(text);
          }}
          onClose={() => onScanningChange?.(false)}
        />
      ) : null}
      {/* Above the list, not in it: it must be seen wherever the list is scrolled to. */}
      {message || add.isPending || photo.busy ? (
        <ThemedText
          role={message?.failed ? 'alert' : 'status'}
          themeColor={message?.failed ? 'danger' : 'textSecondary'}
          style={styles.message}
          testID="wallet-receipt-message">
          {message?.text ?? 'Reading the receipt…'}
        </ThemedText>
      ) : null}
      {body()}
    </View>
  );
}

function MonthRow({ month, total }: { month: string; total: number }) {
  return (
    <View style={styles.month}>
      <ThemedText type="listHeader" role="heading">
        {monthLabel(month)}
      </ThemedText>
      <ThemedText type="footnote" testID={`wallet-month-total-${month}`}>
        {`${formatAmount(total)} RSD`}
      </ThemedText>
    </View>
  );
}

const keyOf = (row: Row) => (row.kind === 'month' ? `m-${row.month}` : row.receipt.id);

const statusText = { pending: 'Pending', failed: 'Failed', ok: '' } as const;

function ReceiptRow({
  receipt,
  groups,
}: {
  receipt: ReceiptListItem;
  groups: readonly AliasGroup[];
}) {
  const name = shopOf(receipt, groups)[1];
  const stacked = useStackedRow();
  const lines = rowLines(stacked);
  const status = statusText[receipt.status];
  const badge = kindLabel(receipt.kind);
  const counted = countsAsSpending(receipt.kind);
  const subtitle = [receiptDate(receipt), status, badge].filter(Boolean).join(' · ');
  return (
    <Pressable
      role="button"
      aria-label={[
        name,
        subtitle,
        receipt.status === 'ok' && receipt.total !== null
          ? `${formatAmount(receipt.total)} RSD`
          : null,
        counted ? null : 'not counted as spending',
      ]
        .filter(Boolean)
        .join(', ')}
      testID={`wallet-receipt-${receipt.id}`}
      onPress={() => router.push({ pathname: '/wallet/receipt/[id]', params: { id: receipt.id } })}>
      <GlassSurface
        kind="glass"
        blur={false}
        radius={Layout.radius.row}
        style={[styles.row, stacked && styles.stacked]}>
        <View style={stacked ? undefined : styles.texts}>
          <ThemedText numberOfLines={lines}>{name}</ThemedText>
          <ThemedText type="footnote" numberOfLines={lines}>
            {subtitle}
          </ThemedText>
        </View>
        {receipt.status === 'ok' && receipt.total !== null ? (
          <ThemedText
            themeColor={counted ? 'text' : 'textTertiary'}
            testID={`wallet-receipt-total-${receipt.id}`}>
            {formatAmount(receipt.total)}
          </ThemedText>
        ) : null}
      </GlassSurface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    padding: Spacing.four,
    gap: Spacing.two,
  },
  header: { width: '100%', gap: Spacing.two, alignItems: 'stretch', paddingBottom: Spacing.two },
  fill: { flex: 1 },
  notice: { gap: Spacing.one, alignItems: 'flex-start' },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: Spacing.three,
  },
  message: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
    paddingTop: Spacing.two,
  },
  month: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    columnGap: Spacing.three,
    paddingTop: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.listRow.gap,
    minHeight: Layout.listRow.minHeight,
    paddingHorizontal: Layout.listRow.paddingHorizontal,
  },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', paddingVertical: Spacing.two },
  texts: { flex: 1 },
});
