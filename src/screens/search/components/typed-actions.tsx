import { createElement, useState } from 'react';

import { readerFor } from '@/components/hook-reader';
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
  return apps.map((app) =>
    app.useTypedActions
      ? createElement(readerFor(app.useTypedActions), {
          key: app.id,
          input: text,
          render: (actions) => (
            <AppActions title={app.title} actions={actions} text={text} onDone={onDone} />
          ),
        })
      : null,
  );
}

type AppActionsProps = Omit<Props, 'apps'> & { title: string; actions: readonly TypedAction[] };

function AppActions({ title, actions, text, onDone }: AppActionsProps) {
  // The row leaves with the words a moment later; a second tap must not save twice.
  const [used, setUsed] = useState<string | null>(null);
  if (actions.length === 0 || used === text) return null;
  return (
    <Group title={title}>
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
