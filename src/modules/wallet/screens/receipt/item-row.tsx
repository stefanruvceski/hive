import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SwipeRow } from '@/components/ui/swipe-row';
import { Fonts, Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { SwipeSide } from '@/utils/swipe';

import {
  type ReceiptItem,
  useDeleteReceiptItem,
  useEditReceiptItem,
} from '../../data/receipt-queries';
import { cleanItemName, number, unitLabel } from '../../domain/fiscal-parse';
import { toMinor } from '../../domain/receipt-events';
import { formatAmount } from '../../domain/receipt-stats';

const toText = (value: number) => String(value).replace('.', ',');

/** An item: swipe towards the end to correct a misread price or quantity, towards the start to delete it. */
export function ItemRow({
  receiptId,
  item,
  open,
  onOpenChange,
}: {
  receiptId: string;
  item: ReceiptItem;
  open: SwipeSide | null;
  onOpenChange: (side: SwipeSide | null) => void;
}) {
  const theme = useTheme();
  const edit = useEditReceiptItem();
  const remove = useDeleteReceiptItem();
  const [editing, setEditing] = useState(false);
  const [quantity, setQuantity] = useState(toText(item.quantity));
  const [price, setPrice] = useState(toText(item.unitPrice / 100));
  const q = number(quantity);
  const p = number(price);
  const valid = q !== null && p !== null;
  const name = cleanItemName(item.name);

  const confirmDelete = () =>
    Alert.alert('Delete this item?', `${name} is taken off this receipt.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => remove.mutate({ receiptId, itemId: item.id }),
      },
    ]);

  return (
    <View style={styles.swipe}>
      <SwipeRow
        open={open}
        onOpenChange={onOpenChange}
        onEdit={() => setEditing(true)}
        onArchive={confirmDelete}
        archiveLabel="Delete"
        enabled={!editing}
        name={name}
        testID={`wallet-receipt-item-${item.id}`}>
        <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.item}>
          <View style={styles.itemHead}>
            <ThemedText style={styles.itemName}>{name}</ThemedText>
            <ThemedText testID={`wallet-receipt-item-total-${item.id}`}>
              {formatAmount(item.total)}
            </ThemedText>
          </View>
          <ThemedText type="footnote">
            {toText(item.quantity)}
            {item.unit ? ` ${unitLabel(item.unit)}` : ''} × {formatAmount(item.unitPrice)}
          </ThemedText>
          {editing ? (
            <View style={styles.editRow}>
              <TextInput
                aria-label="Quantity"
                value={quantity}
                onChangeText={setQuantity}
                keyboardType="decimal-pad"
                maxLength={16}
                selectionColor={theme.accent}
                style={[styles.editInput, { color: theme.text }]}
                testID={`wallet-receipt-item-qty-${item.id}`}
              />
              <TextInput
                aria-label="Unit price"
                value={price}
                onChangeText={setPrice}
                keyboardType="decimal-pad"
                maxLength={16}
                selectionColor={theme.accent}
                style={[styles.editInput, { color: theme.text }]}
                testID={`wallet-receipt-item-price-${item.id}`}
              />
              <PrimaryButton
                label="Save"
                size="compact"
                disabled={!valid}
                onPress={() => {
                  if (q === null || p === null) return;
                  edit.mutate(
                    { receiptId, itemId: item.id, quantity: q, unitPrice: toMinor(p) },
                    { onSuccess: () => setEditing(false) },
                  );
                }}
                testID={`wallet-receipt-item-save-${item.id}`}
              />
              <Pressable
                role="button"
                aria-label="Cancel"
                hitSlop={Spacing.two}
                onPress={() => {
                  setQuantity(toText(item.quantity));
                  setPrice(toText(item.unitPrice / 100));
                  setEditing(false);
                }}
                testID={`wallet-receipt-item-cancel-${item.id}`}>
                <ThemedText themeColor="accentText">Cancel</ThemedText>
              </Pressable>
            </View>
          ) : null}
        </GlassSurface>
      </SwipeRow>
    </View>
  );
}

const styles = StyleSheet.create({
  itemName: { flex: 1 },
  swipe: { borderRadius: Layout.radius.row, overflow: 'hidden' },
  item: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, alignItems: 'stretch' },
  itemHead: { flexDirection: 'row', gap: Spacing.three, justifyContent: 'space-between' },
  editRow: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  editInput: { flex: 1, minHeight: Layout.minTouch, fontSize: 17, fontFamily: Fonts.sans },
});
