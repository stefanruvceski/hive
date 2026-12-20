import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { SaveButton } from '@/components/ui/save-button';
import { Layout, Spacing } from '@/constants/theme';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useToday } from '@/hooks/use-today';
import { minorToText, parseAmount } from '@/utils/amount';

import {
  type Group as SplitGroupRow,
  type Payment,
  type Person,
  useDeletePayment,
  useSavePayment,
  useSplitState,
} from '../../data/queries';
import { isIsoDate } from '../../domain/dates';
import { saveErrorText } from '../../domain/errors';
import { DateField } from '../components/date-field';
import { Chips, Field, Group } from '../components/fields';
import { Gate } from '../components/gate';
import { SplitScreen } from '../components/split-screen';

export type SettleParams = {
  groupId?: string;
  id?: string;
  fromId?: string;
  toId?: string;
  /** Minor units, from the debt the user tapped. */
  amount?: string;
};

/** Record that someone paid someone back (or edit such a record). */
export function SplitSettle(params: SettleParams) {
  const state = useSplitState();
  const title = params.id ? 'Edit payment' : 'Settle up';
  const data = state.data;
  if (!data) {
    return (
      <SplitScreen id="split-settle" title={title}>
        <Gate queries={[state]} id="split-settle">
          {null}
        </Gate>
      </SplitScreen>
    );
  }
  const payment = params.id ? data.payments.find((p) => p.id === params.id) : undefined;
  const group = data.groups.find((g) => g.id === (payment?.groupId ?? params.groupId));
  if (!group) {
    return (
      <SplitScreen id="split-settle" title={title}>
        <ThemedText themeColor="textSecondary" testID="split-settle-missing">
          This group is gone.
        </ThemedText>
      </SplitScreen>
    );
  }
  return (
    <SettleForm
      title={title}
      group={group}
      people={data.people}
      payment={payment}
      params={params}
    />
  );
}

function SettleForm({
  title,
  group,
  people,
  payment,
  params,
}: {
  title: string;
  group: SplitGroupRow;
  people: Person[];
  payment?: Payment;
  params: SettleParams;
}) {
  const today = useToday();
  const save = useSavePayment();
  const remove = useDeletePayment();
  const first = group.members[0] ?? '';
  const second = group.members[1] ?? '';
  const [fromId, setFromId] = useState(payment?.fromId ?? params.fromId ?? second);
  const [toId, setToId] = useState(payment?.toId ?? params.toId ?? first);
  const suggested = Number(params.amount);
  const [amount, setAmount] = useState(
    payment
      ? minorToText(payment.amountMinor)
      : Number.isFinite(suggested) && suggested > 0
        ? minorToText(suggested)
        : '',
  );
  const [date, setDate] = useState(payment?.date ?? today);
  const [note, setNote] = useState(payment?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const leave = useConfirmDiscard({ fromId, toId, amount, date, note });
  const name = (id: string) => {
    const p = people.find((x) => x.id === id);
    return p?.isMe ? 'You' : (p?.name ?? '?');
  };
  const options = group.members.map((m) => ({ value: m, label: name(m) }));

  const submit = () => {
    const minor = parseAmount(amount);
    if (minor === null) return setError('Enter an amount greater than zero.');
    if (fromId === toId) return setError('Pick two different people.');
    if (!isIsoDate(date)) return setError('Pick a date.');
    setError(null);
    save.mutate(
      { id: payment?.id ?? null, groupId: group.id, fromId, toId, amount: minor, date, note },
      {
        onSuccess: () => leave(() => router.back()),
        onError: (e) => setError(saveErrorText(e)),
      },
    );
  };

  const confirmDelete = () => {
    if (!payment) return;
    Alert.alert('Delete this payment?', 'The debt it paid comes back.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          remove.mutate(payment.id, {
            onSuccess: () => leave(() => router.back()),
            onError: () => Alert.alert('Could not delete', 'Nothing was removed. Try again.'),
          }),
      },
    ]);
  };

  return (
    <SplitScreen
      id="split-settle"
      title={title}
      trailing={
        <SaveButton onPress={submit} disabled={save.isPending} testID="split-settle-save" />
      }>
      <Group title="Who paid">
        <Chips options={options} value={fromId} onChange={setFromId} idPrefix="split-settle-from" />
      </Group>
      <Group title="Paid to">
        <Chips options={options} value={toId} onChange={setToId} idPrefix="split-settle-to" />
      </Group>
      <Group title="Amount">
        <View style={styles.row}>
          <View style={styles.flex}>
            <Field
              label="Amount"
              value={amount}
              onChangeText={setAmount}
              placeholder="0.00"
              keyboardType="decimal-pad"
              testID="split-settle-amount"
            />
          </View>
          <ThemedText themeColor="textTertiary">{group.currency}</ThemedText>
        </View>
        <DateField label="Date" value={date} onChange={setDate} testID="split-settle-date" />
      </Group>
      <Group title="Note">
        <Field
          label="Note"
          value={note}
          onChangeText={setNote}
          placeholder="Cash, bank transfer…"
          testID="split-settle-note"
        />
      </Group>
      {error ? (
        <ThemedText themeColor="danger" role="alert" testID="split-settle-error">
          {error}
        </ThemedText>
      ) : null}
      {payment ? (
        <Pressable
          role="button"
          aria-label="Delete payment"
          onPress={confirmDelete}
          testID="split-settle-delete"
          style={styles.delete}>
          <ThemedText themeColor="danger">Delete payment</ThemedText>
        </Pressable>
      ) : null}
    </SplitScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  delete: {
    minHeight: Layout.minTouchAndroid,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
