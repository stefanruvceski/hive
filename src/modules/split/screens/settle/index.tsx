import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { DateField } from '@/components/ui/date-field';
import { EmptyState } from '@/components/ui/empty-state';
import { Chips, Field, Group } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { QueryGate } from '@/components/ui/query-gate';
import { SaveButton } from '@/components/ui/save-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { useToday } from '@/hooks/use-today';
import { amountError, formatExact, minorToField, parseAmount } from '@/utils/amount';
import { goBack } from '@/utils/navigation';

import {
  type Group as SplitGroupRow,
  type Payment,
  type SplitState,
  useDeletePayment,
  useRestorePayment,
  useSavePayment,
  useSplitState,
} from '../../data/queries';
import { owedBetween } from '../../domain/balances';
import { isIsoDate } from '../../domain/dates';
import { saveErrorText } from '../../domain/errors';
import { ledgerOf } from '../../domain/overview';
import { namesOf } from '../../domain/people';
import { UnitField } from '../components/unit-field';
import { useLastSeen } from '../components/use-last-seen';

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
  const payment = useLastSeen(
    params.id,
    params.id ? data?.payments.find((p) => p.id === params.id) : undefined,
  );
  if (!data) {
    return (
      <ModuleScreen id="split-settle" title={title}>
        <QueryGate queries={[state]} id="split-settle">
          {null}
        </QueryGate>
      </ModuleScreen>
    );
  }
  const group = data.groups.find((g) => g.id === (payment?.groupId ?? params.groupId));
  if ((params.id && !payment) || !group) {
    return (
      <ModuleScreen id="split-settle" title={title} scrolls={false}>
        {params.id && !payment ? (
          <EmptyState title="This payment no longer exists" testID="split-settle-payment-missing" />
        ) : (
          <EmptyState title="This group is gone" testID="split-settle-missing" />
        )}
      </ModuleScreen>
    );
  }
  return (
    // Keyed by what opened it: another payment or debt on the same screen starts a fresh form.
    <SettleForm
      key={[params.id, group.id, params.fromId, params.toId, params.amount].join('|')}
      title={title}
      group={group}
      data={data}
      payment={payment}
      params={params}
    />
  );
}

function SettleForm({
  title,
  group,
  data,
  payment,
  params,
}: {
  title: string;
  group: SplitGroupRow;
  data: SplitState;
  payment?: Payment;
  params: SettleParams;
}) {
  const today = useToday();
  const save = useSavePayment();
  const remove = useDeletePayment();
  const restore = useRestorePayment();
  const guard = useSubmitGuard();
  const first = group.members[0] ?? '';
  const second = group.members[1] ?? '';
  // A link can name someone who has left the group: no chip would show them as chosen.
  const member = (id: string | undefined) =>
    id !== undefined && group.members.includes(id) ? id : undefined;
  const [fromId, setFromId] = useState(payment?.fromId ?? member(params.fromId) ?? second);
  const [toId, setToId] = useState(payment?.toId ?? member(params.toId) ?? first);
  const suggested = Number(params.amount);
  const [amount, setAmount] = useState(
    payment
      ? minorToField(payment.amountMinor)
      : Number.isFinite(suggested) && suggested > 0
        ? minorToField(suggested)
        : '',
  );
  const [date, setDate] = useState(payment?.date ?? today);
  const [note, setNote] = useState(payment?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const leave = useConfirmDiscard({ fromId, toId, amount, date, note });
  const name = namesOf(data.people);
  const options = group.members.map((m) => ({ value: m, label: name(m) }));
  // What the payer owes the receiver without this payment, to warn before paying back too much.
  const owed = owedBetween(
    ledgerOf(
      group,
      data.expenses,
      data.payments.filter((p) => p.id !== payment?.id),
    ),
    fromId,
    toId,
  );
  const typed = parseAmount(amount);
  const overpays = fromId !== toId && typed !== null && typed > owed;

  const submit = () => {
    const minor = parseAmount(amount);
    if (minor === null) return setError(amountError(amount));
    if (fromId === toId) return setError('Pick two different people.');
    if (!isIsoDate(date)) return setError('Pick a date.');
    setError(null);
    guard((release) =>
      save.mutate(
        { id: payment?.id ?? null, groupId: group.id, fromId, toId, amount: minor, date, note },
        {
          onSuccess: () => leave(() => goBack()),
          onError: (e) => {
            release();
            setError(saveErrorText(e));
          },
        },
      ),
    );
  };

  const deleteNow = (gone: Payment) =>
    guard((release) =>
      remove.mutate(gone.id, {
        onSuccess: () => {
          leave(() => goBack());
          showSnackbar({
            message: 'Payment deleted. The debt it paid is back.',
            actionLabel: 'Undo',
            // This screen is closed by then, so its own callbacks would no longer run.
            onAction: () =>
              restore
                .mutateAsync(gone)
                .catch(() =>
                  showSnackbar({ message: 'Could not undo the delete.', tone: 'error' }),
                ),
          });
        },
        onError: () => {
          release();
          setError('Could not delete. Nothing was removed; try again.');
        },
      }),
    );

  return (
    <ModuleScreen
      id="split-settle"
      title={title}
      error={error}
      trailing={
        <SaveButton onPress={submit} disabled={save.isPending} testID="split-settle-save" />
      }>
      <Group title="Who paid">
        <Chips
          label="Who paid"
          options={options}
          value={fromId}
          onChange={setFromId}
          idPrefix="split-settle-from"
        />
      </Group>
      <Group title="Paid to">
        <Chips
          label="Paid to"
          options={options}
          value={toId}
          onChange={setToId}
          idPrefix="split-settle-to"
        />
      </Group>
      <Group title="How much">
        <UnitField
          label="Amount"
          value={amount}
          onChangeText={setAmount}
          placeholder="0"
          unit={group.currency}
          testID="split-settle-amount"
        />
        {overpays ? (
          <ThemedText type="footnote" themeColor="danger" testID="split-settle-overpay">
            {owed > 0
              ? `${name(fromId)} owes ${name(toId)} ${formatExact(owed, group.currency)}. This pays back more, so ${name(toId)} will owe the rest.`
              : `${name(fromId)} owes ${name(toId)} nothing. This payment makes ${name(toId)} owe it back.`}
          </ThemedText>
        ) : null}
        <DateField label="Date" value={date} onChange={setDate} testID="split-settle-date" />
      </Group>
      <Group>
        <Field
          label="Note"
          value={note}
          onChangeText={setNote}
          placeholder="Cash, bank transfer…"
          testID="split-settle-note"
        />
      </Group>
      {payment ? (
        <TextButton
          label="Delete payment"
          destructive
          onPress={() => deleteNow(payment)}
          testID="split-settle-delete"
        />
      ) : null}
    </ModuleScreen>
  );
}
