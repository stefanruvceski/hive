import { EmptyState } from '@/components/ui/empty-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { QueryGate } from '@/components/ui/query-gate';

import { useSplitState } from '../../data/queries';
import { useLastSeen } from '../components/use-last-seen';
import { SettingsForm } from './components/settings-form';

/** Create a group or change one: people, currency, simplify, a default split, archive. */
export function SplitGroupSettings({ id }: { id?: string }) {
  const state = useSplitState();
  const title = id ? 'Group settings' : 'New group';
  const data = state.data;
  const group = useLastSeen(id, id ? data?.groups.find((g) => g.id === id) : undefined);
  if (!data) {
    return (
      <ModuleScreen id="split-group-settings" title={title}>
        <QueryGate queries={[state]} id="split-group-settings">
          {null}
        </QueryGate>
      </ModuleScreen>
    );
  }
  if (id && !group) {
    return (
      <ModuleScreen id="split-group-settings" title={title} scrolls={false}>
        <EmptyState title="This group is gone" testID="split-group-settings-missing" />
      </ModuleScreen>
    );
  }
  return <SettingsForm key={group?.id ?? 'new'} title={title} group={group} data={data} />;
}
