import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Chips, Field, Group } from '@/components/ui/form-fields';
import { businessByPib, useBusinesses } from '@/hooks/use-businesses';
import { isValidPib } from '@/utils/pib';

import { type Receipt, useSetReceiptOwner } from '../../data/receipt-queries';
import { isPib } from '../../domain/receipt-events';

const PERSONAL = 'personal';
const OTHER = 'other';
const pibValue = (pib: string) => `pib:${pib}`;

/**
 * Whose receipt it is: Personal, a business Money and Wallet both know, or a new PIB as the
 * fallback. The chosen pill is the current owner; the header's check appears only when there is a
 * change to save.
 */
export function useOwnerEditor(receipt: Receipt) {
  const setOwner = useSetReceiptOwner();
  const businesses = useBusinesses().data ?? [];
  const live = businesses.filter((b) => !b.archivedAt || b.pib === receipt.buyerTin);
  const current = businessByPib(businesses, receipt.buyerTin);
  const [choice, setChoice] = useState(() =>
    receipt.buyerTin === null ? PERSONAL : current ? pibValue(current.pib) : OTHER,
  );
  const [pib, setPib] = useState(current ? '' : (receipt.buyerTin ?? ''));

  const options = [
    { value: PERSONAL, label: 'Personal' },
    ...live.map((b) => ({ value: pibValue(b.pib), label: b.name })),
    { value: OTHER, label: 'Another PIB' },
  ];
  const typed = pib.trim();
  const target =
    choice === PERSONAL ? null : choice === OTHER ? typed : choice.slice('pib:'.length);
  const problem =
    choice === OTHER && typed.length > 0 && !isPib(typed)
      ? `A PIB has 9 digits (${typed.length} typed).`
      : null;
  const valid = choice === PERSONAL || (target !== null && isPib(target));
  const changed = target !== receipt.buyerTin;
  // Only a warning: the number is on paper in front of the user, who may know better.
  const doubt =
    choice === OTHER && isPib(typed) && !isValidPib(typed)
      ? "This PIB's last digit doesn't fit the others. Check it against the receipt."
      : null;
  return {
    options,
    choice,
    setChoice,
    pib,
    setPib,
    problem,
    doubt,
    failed: setOwner.isError,
    canSave: changed && valid,
    save: () => setOwner.mutate({ id: receipt.id, buyerTin: target }),
  };
}

export function OwnerEditor({ editor }: { editor: ReturnType<typeof useOwnerEditor> }) {
  return (
    <Group title="Belongs to">
      <Chips
        label="Belongs to"
        options={editor.options}
        value={editor.choice}
        onChange={editor.setChoice}
        idPrefix="wallet-receipt-owner"
      />
      {editor.choice === OTHER ? (
        <Field
          label="Company PIB"
          value={editor.pib}
          onChangeText={editor.setPib}
          keyboardType="number-pad"
          maxLength={9}
          testID="wallet-receipt-owner-pib"
        />
      ) : null}
      {editor.problem ? (
        <ThemedText role="alert" themeColor="danger" testID="wallet-receipt-owner-problem">
          {editor.problem}
        </ThemedText>
      ) : null}
      {editor.doubt ? (
        <ThemedText role="status" type="hint" testID="wallet-receipt-owner-doubt">
          {editor.doubt}
        </ThemedText>
      ) : null}
    </Group>
  );
}
