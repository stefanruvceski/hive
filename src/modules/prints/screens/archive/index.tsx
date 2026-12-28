import { EmptyState } from '@/components/ui/empty-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { OverflowMenu } from '@/components/ui/overflow-menu';
import { QueryGate } from '@/components/ui/query-gate';

import { PrintList } from '../../components/print-list';
import { useListActions } from '../../components/use-list-actions';
import { useArchivedPrints } from '../../data/queries';

/** The prints that were put away: they can be opened, put back or deleted. */
export function PrintsArchive() {
  const prints = useArchivedPrints();
  const { putBack, remove } = useListActions();
  const ids = prints.data?.map(({ id }) => id) ?? [];
  return (
    <ModuleScreen
      id="prints-archive"
      title="Archived prints"
      scrolls={false}
      trailing={
        ids.length > 0 ? (
          <OverflowMenu
            label="More actions"
            items={[
              {
                label: 'Put all back',
                icon: { ios: 'arrow.uturn.backward', android: 'restore', web: 'restore' },
                onPress: () => putBack(ids),
                testID: 'prints-archive-put-back',
              },
              {
                label: 'Delete all archived',
                icon: { ios: 'trash', android: 'delete', web: 'delete' },
                destructive: true,
                onPress: () => remove(ids),
                testID: 'prints-archive-delete',
              },
            ]}
            testID="prints-archive-menu"
          />
        ) : null
      }>
      <QueryGate queries={[prints]} id="prints-archive">
        <PrintList
          prints={prints.data}
          empty={
            <EmptyState
              title="Nothing archived"
              description="Swipe a print to the right to put it away here."
              testID="prints-archive-empty"
            />
          }
          testID="prints-archive-list"
        />
      </QueryGate>
    </ModuleScreen>
  );
}
