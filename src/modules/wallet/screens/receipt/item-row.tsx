import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FormError } from '@/components/ui/form-error';
import { Field } from '@/components/ui/form-fields';
import { GlassSurface } from '@/components/ui/glass-surface';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SwipeRow } from '@/components/ui/swipe-row';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { useNumberFormat } from '@/hooks/use-number-format';
import { minorToField, numberToField } from '@/utils/amount';
import type { SwipeSide } from '@/utils/swipe';

import {
  type ReceiptItem,
  useDeleteReceiptItem,
  useEditReceiptItem,
} from '../../data/receipt-queries';
import { cleanItemName, unitLabel } from '../../domain/fiscal-parse';
import { itemProblem, parsePrice, parseQuantity } from '../../domain/item-edit';
import { formatAmount } from '../../domain/receipt-stats';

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
  const format = useNumberFormat();
  const edit = useEditReceiptItem();
  const remove = useDeleteReceiptItem();
  // What is typed; null while the row is only shown.
  const [draft, setDraft] = useState<{ quantity: string; price: string } | null>(null);
  const quantityText = numberToField(item.quantity, format);
  const name = cleanItemName(item.name);
  const problem = draft ? itemProblem(draft.quantity, draft.price) : null;

  const save = () => {
    if (!draft) return;
    const quantity = parseQuantity(draft.quantity);
    const unitPrice = parsePrice(draft.price);
    if (quantity === null || unitPrice === null) return;
    edit.mutate(
      { receiptId, itemId: item.id, quantity, unitPrice },
      { onSuccess: () => setDraft(null) },
    );
  };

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
        onEdit={() =>
          setDraft({ quantity: quantityText, price: minorToField(item.unitPrice, format) })
        }
        onArchive={confirmDelete}
        archiveLabel="Delete"
        enabled={draft === null}
        name={name}
        testID={`wallet-receipt-item-${item.id}`}>
        {(actions) => (
          <GlassSurface
            kind="glass"
            // Rows of a long receipt: a live blur behind each one makes scrolling stutter.
            blur={false}
            radius={Layout.radius.row}
            style={styles.item}>
            {/* One stop for a screen reader; the fields under it stay reachable on their own. */}
            <View
              accessible
              style={styles.itemText}
              testID={`wallet-receipt-item-row-${item.id}`}
              {...actions}>
              <View style={styles.itemHead}>
                <ThemedText style={styles.itemName}>{name}</ThemedText>
                <ThemedText testID={`wallet-receipt-item-total-${item.id}`}>
                  {formatAmount(item.total)}
                </ThemedText>
              </View>
              <ThemedText type="footnote">
                {quantityText}
                {item.unit ? ` ${unitLabel(item.unit)}` : ''} × {formatAmount(item.unitPrice)}
              </ThemedText>
            </View>
            {edit.isError || remove.isError ? (
              <FormError
                message="The change was not saved. Try again."
                type="footnote"
                testID={`wallet-receipt-item-failed-${item.id}`}
              />
            ) : null}
            {draft ? (
              <>
                <View style={styles.editRow}>
                  <View style={styles.editField}>
                    <Field
                      label="Quantity"
                      value={draft.quantity}
                      onChangeText={(quantity) => setDraft({ ...draft, quantity })}
                      keyboardType="decimal-pad"
                      maxLength={16}
                      selectTextOnFocus
                      testID={`wallet-receipt-item-qty-${item.id}`}
                    />
                  </View>
                  <View style={styles.editField}>
                    <Field
                      label="Unit price"
                      value={draft.price}
                      onChangeText={(price) => setDraft({ ...draft, price })}
                      keyboardType="decimal-pad"
                      maxLength={16}
                      selectTextOnFocus
                      testID={`wallet-receipt-item-price-${item.id}`}
                    />
                  </View>
                </View>
                {problem ? (
                  <FormError
                    message={problem}
                    type="footnote"
                    testID={`wallet-receipt-item-problem-${item.id}`}
                  />
                ) : null}
                <View style={styles.buttons}>
                  <TextButton
                    label="Cancel"
                    onPress={() => setDraft(null)}
                    testID={`wallet-receipt-item-cancel-${item.id}`}
                  />
                  <PrimaryButton
                    label="Save"
                    size="compact"
                    disabled={problem !== null}
                    onPress={save}
                    testID={`wallet-receipt-item-save-${item.id}`}
                  />
                </View>
              </>
            ) : null}
          </GlassSurface>
        )}
      </SwipeRow>
    </View>
  );
}

const styles = StyleSheet.create({
  itemName: { flex: 1 },
  swipe: { borderRadius: Layout.radius.row, overflow: 'hidden' },
  item: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, alignItems: 'stretch' },
  itemText: { gap: Spacing.half },
  itemHead: { flexDirection: 'row', gap: Spacing.three, justifyContent: 'space-between' },
  editRow: { flexDirection: 'row', gap: Spacing.three },
  editField: { flex: 1 },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: Spacing.three,
  },
});
