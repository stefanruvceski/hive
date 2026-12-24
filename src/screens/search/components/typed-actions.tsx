import { useState } from 'react';

import { Group, LinkRow } from '@/components/ui/form-fields';
import type { HiveModule } from '@/modules/registry';
import type { TypedAction } from '@/utils/typed-action';

type Props = {
  /** Only apps the user may see now: a locked one is not asked. */
  apps: readonly HiveModule[];
  text: string;
  /** Something was saved: the words have done their work. */
  onDone: () => void;
};

/** What the typed words can do, app by app. Saved with one tap, and the app offers Undo. */
export function TypedActions({ apps, text, onDone }: Props) {
  return apps.flatMap((app) =>
    app.useTypedActions ? (
      <AppActions key={app.id} app={app} use={app.useTypedActions} text={text} onDone={onDone} />
    ) : (
      []
    ),
  );
}

function AppActions({
  app,
  use: useActions,
  text,
  onDone,
}: Omit<Props, 'apps'> & { app: HiveModule; use: (text: string) => readonly TypedAction[] }) {
  // The row leaves with the words a moment later; a second tap must not save twice.
  const [used, setUsed] = useState<string | null>(null);
  const actions = useActions(text);
  if (actions.length === 0 || used === text) return null;
  return (
    <Group title={app.title}>
      {actions.map((action) => (
        <LinkRow
          key={action.id}
          title={action.title}
          value={action.detail}
          onPress={() => {
            if (used === text) return;
            setUsed(text);
            action.run();
            onDone();
          }}
          testID={`search-do-${action.id}`}
        />
      ))}
    </Group>
  );
}
