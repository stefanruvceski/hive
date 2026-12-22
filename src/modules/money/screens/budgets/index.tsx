import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { amountError, formatMinor, minorToField, parseAmount } from '@/utils/amount';

import { useBudgets, useSetBudget } from '../../data/budget-queries';
import { useCategories, useEntries, useItems } from '../../data/queries';
import { budgetEntries, budgetStatus, effectiveLimit } from '../../domain/budgets';
import { isMonth, monthLabel, monthOf, monthWindow, shiftMonth } from '../../domain/dates';
import { spendingByCategory } from '../../domain/entries';
import { categoryLabel } from '../../domain/owners';
import { budgetNote } from '../components/budget-strip';
import { Field, Group } from '../components/fields';
import { Gate } from '../components/gate';
import { MoneyScreen } from '../components/money-screen';
import { ShareBar } from '../components/share-bar';
import { Stepper } from '../components/stepper';
import { useMoneyView } from '../components/use-money-view';
import { ViewChips } from '../components/view-chips';

/** Monthly limits per expense category of the open view, with a month's spending against them. */
export function MoneyBudgets({ startMonth }: { startMonth?: string }) {
  const today = useToday();
  const current = monthOf(today);
  const [month, setMonth] = useState(startMonth && isMonth(startMonth) ? startMonth : current);
  const range = monthWindow(month);
  const entries = useEntries(range);
  const items = useItems(range);
  const categories = useCategories();
  const budgets = useBudgets();
  const scope = useMoneyView();
  const past = month < current;
  const spent = spendingByCategory(
    budgetEntries(
      (entries.data ?? []).filter((entry) => monthOf(entry.date) === month),
      scope.view,
    ),
    items.data ?? [],
  );
  const budgetCategories = (categories.data ?? []).filter(
    (c) => scope.categorySpaces.includes(c.space) && c.kind === 'expense' && !c.archivedAt,
  );
  const shared = scope.categorySpaces.includes('business') && scope.live.length > 1;

  return (
    <MoneyScreen id="money-budgets" title="Budgets">
      <Gate queries={[entries, items, categories, budgets, ...scope.queries]} id="money-budgets">
        <ViewChips view={scope.view} businesses={scope.live} onChange={scope.setView} />
        <Stepper
          label={monthLabel(month)}
          unit="month"
          onPrevious={() => setMonth(shiftMonth(month, -1))}
          // One month ahead is enough to prepare the next one.
          onNext={month <= current ? () => setMonth(shiftMonth(month, 1)) : undefined}
          idPrefix="money-budgets-month"
        />
        <ThemedText type="footnote" themeColor="textTertiary" testID="money-budgets-note">
          {[
            past
              ? 'A month that is over keeps the limits it had.'
              : `Limits for ${monthLabel(month)} on. Past months keep the limit they had.`,
            shared
              ? 'Your businesses share these limits: spending is added up over all of them.'
              : '',
          ]
            .filter(Boolean)
            .join(' ')}
        </ThemedText>
        {budgetCategories.length === 0 ? (
          <ThemedText themeColor="textTertiary" testID="money-budgets-empty">
            No expense categories here yet. Add one under Categories to set a limit.
          </ThemedText>
        ) : (
          <Group>
            {budgetCategories.map((c) => (
              <BudgetRow
                // Keyed by month too: text being typed belongs to the month it was typed in.
                key={`${c.id}-${month}`}
                id={c.id}
                label={categoryLabel(c, scope.view === 'all')}
                month={month}
                limit={effectiveLimit(budgets.data ?? [], c.id, month)}
                spent={spent.get(c.id) ?? 0}
                editable={!past}
              />
            ))}
          </Group>
        )}
      </Gate>
    </MoneyScreen>
  );
}

/** What was typed as a limit in minor units; 0 (or nothing) removes it, null is not an amount. */
const parseLimit = (text: string): number | null =>
  /^0*([.,]0*)?$/.test(text.trim()) ? 0 : parseAmount(text);

function BudgetRow({
  id,
  label,
  month,
  limit,
  spent,
  editable,
}: {
  id: string;
  label: string;
  month: string;
  limit: number | null;
  spent: number;
  editable: boolean;
}) {
  const setBudget = useSetBudget();
  // null = show the saved limit; text while typing, and while it is not an amount.
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const status = limit ? budgetStatus(spent, limit) : null;
  const note = status && limit ? budgetNote({ ...status, spent, limit }) : null;

  const submit = () => {
    if (text === null) return;
    const parsed = parseLimit(text);
    if (parsed === null) return setError(amountError(text));
    setError(null);
    setText(null);
    if (parsed !== (limit ?? 0)) {
      setBudget.mutate({ categoryId: id, fromMonth: month, limitMinor: parsed });
    }
  };

  return (
    <View style={styles.row} testID={`money-budget-${id}`}>
      <View style={styles.top}>
        <ThemedText>{label}</ThemedText>
        <ThemedText
          type="footnote"
          themeColor={note ? 'danger' : 'textTertiary'}
          testID={`money-budget-status-${id}`}>
          {limit
            ? `${formatMinor(spent)} of ${formatMinor(limit)}${note ? ` · ${note}` : ''}`
            : `${formatMinor(spent)} spent`}
        </ThemedText>
      </View>
      {status ? (
        <ShareBar
          share={status.ratio}
          tone={note ? 'danger' : 'accent'}
          label={`${label} budget`}
        />
      ) : null}
      {editable ? (
        <Field
          label={`${label} monthly limit in RSD`}
          value={text ?? (limit ? minorToField(limit) : '')}
          onChangeText={(next) => {
            setText(next);
            setError(null);
          }}
          placeholder="No limit"
          keyboardType="decimal-pad"
          selectTextOnFocus
          error={error ?? (setBudget.isError ? 'Could not save. Try again.' : undefined)}
          testID={`money-budget-input-${id}`}
          onEndEditing={submit}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: Spacing.one, paddingVertical: Spacing.two },
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: Spacing.three,
  },
});
