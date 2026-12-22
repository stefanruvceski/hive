import { EmptyState } from '@/components/ui/empty-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { QueryGate } from '@/components/ui/query-gate';
import { handedOver } from '@/utils/expense-draft';

import { type SplitState, useSplitState } from '../../data/queries';
import { lastUsedGroup } from '../../domain/expense-form';
import { useLastSeen } from '../components/use-last-seen';
import { ExpenseForm } from './components/expense-form';

type Params = {
  groupId?: string;
  id?: string;
  /** Starts a new expense from what another app handed over (a Wallet receipt). */
  from?: string;
};

/** Add or edit an expense: who paid, how it is split, with a live "who owes what". */
export function SplitExpense({ groupId, id, from }: Params) {
  const state = useSplitState();
  const title = id ? 'Edit expense' : 'New expense';
  const data = state.data;
  const expense = useLastSeen(id, id ? data?.expenses.find((e) => e.id === id) : undefined);
  if (!data) {
    return (
      <ModuleScreen id="split-expense" title={title}>
        <QueryGate queries={[state]} id="split-expense">
          {null}
        </QueryGate>
      </ModuleScreen>
    );
  }
  if (id && !expense) return <Problem title={title} text="This expense is gone" name="missing" />;
  const groups = groupsFor(data, expense?.groupId ?? groupId);
  if (!groups) return <Problem title={title} text="This group is gone" name="group-missing" />;
  const [start] = groups;
  if (!start || !data.me) {
    return data.groups.length > 0 ? (
      <Problem
        title={title}
        text="All your groups are archived"
        description="Unarchive one in its settings, or make a new group."
        name="no-group"
      />
    ) : (
      <Problem title={title} text="Add someone to share with first" name="no-group" />
    );
  }
  return (
    <ExpenseForm
      key={expense?.id ?? 'new'}
      title={title}
      data={data}
      groups={groups}
      start={start}
      expense={expense}
      draft={expense ? undefined : handedOver(from)}
      me={data.me.id}
    />
  );
}

/**
 * The groups to choose from, the one to start in first. A group asked for by id is always that
 * one, archived or not: falling back to another would put the expense on the wrong people. Null
 * when it no longer exists.
 */
function groupsFor(data: SplitState, groupId: string | undefined) {
  const live = data.groups.filter((g) => !g.archivedAt);
  if (groupId !== undefined) {
    const asked = data.groups.find((g) => g.id === groupId);
    return asked ? [asked, ...live.filter((g) => g !== asked)] : null;
  }
  const last = lastUsedGroup(
    data.expenses,
    live.map((g) => g.id),
  );
  return [...live.filter((g) => g.id === last), ...live.filter((g) => g.id !== last)];
}

function Problem({
  title,
  text,
  description,
  name,
}: {
  title: string;
  text: string;
  description?: string;
  name: string;
}) {
  return (
    <ModuleScreen id="split-expense" title={title} scrolls={false}>
      <EmptyState title={text} description={description} testID={`split-expense-${name}`} />
    </ModuleScreen>
  );
}
