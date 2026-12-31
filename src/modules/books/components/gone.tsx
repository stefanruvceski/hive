import { EmptyState } from '@/components/ui/empty-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { QueryGate } from '@/components/ui/query-gate';

type Props = {
  id: string;
  title: string;
  query: Parameters<typeof QueryGate>[0]['queries'][number];
};

/** What a screen about one item shows until the item is there, or when it no longer is. */
export function Gone({ id, title, query }: Props) {
  return (
    <ModuleScreen id={id} title={title} scrolls={false}>
      <QueryGate queries={[query]} id={id}>
        <EmptyState
          title="No longer on your shelf"
          description="It was deleted, or the link is old."
          testID={`${id}-missing`}
        />
      </QueryGate>
    </ModuleScreen>
  );
}
