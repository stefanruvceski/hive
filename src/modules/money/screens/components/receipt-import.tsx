import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';

import { useReceiptSync } from '../../data/receipt-import';

/**
 * Keeps Money in step with Wallet's receipts. The first time, with receipts already scanned, it
 * asks before importing them; afterwards they arrive on their own and this shows nothing.
 */
export function ReceiptImport() {
  const { waiting, importNow, importing, failed = false } = useReceiptSync();
  if (waiting === 0 && !failed) return null;
  if (waiting === 0) {
    return (
      <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.card}>
        <ThemedText role="alert" testID="money-import-failed">
          The last receipts from Wallet could not be added here.
        </ThemedText>
        <TextButton
          label="Try again"
          align="start"
          disabled={importing}
          onPress={importNow}
          testID="money-import-retry"
        />
      </GlassSurface>
    );
  }
  return (
    <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.card} testID="money-import">
      <ThemedText>
        {waiting === 1 ? '1 scanned receipt is' : `${waiting} scanned receipts are`} waiting in
        Wallet.
      </ThemedText>
      <PrimaryButton
        label={`Import ${waiting} ${waiting === 1 ? 'receipt' : 'receipts'}`}
        disabled={importing}
        onPress={importNow}
        testID="money-import-receipts"
      />
      {importing ? (
        <ThemedText type="footnote" role="alert" testID="money-importing">
          Importing… this can take a few seconds.
        </ThemedText>
      ) : null}
      {failed ? (
        <ThemedText type="footnote" themeColor="danger" role="alert" testID="money-import-failed">
          The import did not go through. Nothing was added; try again.
        </ThemedText>
      ) : null}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  card: { padding: Layout.listRow.paddingHorizontal, gap: Spacing.two },
});
