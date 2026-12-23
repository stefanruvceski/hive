import { router } from 'expo-router';
import { useDeferredValue, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { ErrorState } from '@/components/ui/error-state';
import { Field, Group, LinkRow } from '@/components/ui/form-fields';
import { LoadingState } from '@/components/ui/loading-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { TextButton } from '@/components/ui/text-button';
import { unlock } from '@/hooks/use-app-lock';
import { useOpenApps } from '@/hooks/use-open-apps';
import { hiveModules } from '@/modules/registry';
import { searchRows } from '@/utils/app-search';
import { formatDate } from '@/utils/format-date';
import { isoToDate } from '@/utils/iso-date';

import { TypedActions } from './components/typed-actions';
import { type SearchApp, useSearchRows } from './use-search-rows';

/**
 * Search across every app shown on Home. A locked app is not read, let alone shown, until the
 * user unlocks it here; its results go away again with the lock. What the words can do ("coffee
 * 350" → an expense) stands above what they find.
 */
export function Search() {
  const [query, setQuery] = useState('');
  // Typing stays quick in a long history: the results follow the field when there is time.
  const wanted = useDeferredValue(query);
  const { open, shut } = useOpenApps(
    hiveModules.filter((app): app is SearchApp => app.searchRows !== undefined),
  );
  const results = useSearchRows(open);

  const failed = results.find((result) => result.isError && result.data === undefined);
  const loading = results.some((result) => result.isPending);
  const found = open.flatMap((app, index) => {
    const { rows, more } = searchRows(results[index]?.data ?? [], wanted);
    return rows.length > 0 ? [{ app, rows, more }] : [];
  });
  const typed = wanted.trim() !== '';
  const names = shut.map((app) => app.title).join(' and ');

  return (
    <ModuleScreen id="search" title="Search">
      <Group>
        <Field
          label="Search all apps"
          value={query}
          onChangeText={setQuery}
          placeholder="Name, note, item or amount"
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          testID="search-query"
        />
      </Group>
      {shut.length > 0 ? (
        <TextButton
          label={`Unlock ${names} to search there too`}
          align="start"
          onPress={() => void unlock(`Search ${names}`)}
          testID="search-unlock"
        />
      ) : null}
      {failed ? (
        <ErrorState
          error={failed.error}
          onRetry={() => void failed.refetch()}
          testID="search-error"
        />
      ) : null}
      {typed ? (
        <TypedActions apps={open} text={wanted} onDone={() => setQuery('')} />
      ) : (
        <ThemedText type="hint" testID="search-hint">
          Or write what happened: “coffee 350”, “82,4 kg”, “todo call mom”, or a habit you did.
        </ThemedText>
      )}
      {found.map(({ app, rows, more }) => (
        <Group key={app.id} title={app.title}>
          {rows.map((row) => (
            <LinkRow
              key={row.id}
              title={row.title}
              value={row.date ? `${row.detail} · ${formatDate(isoToDate(row.date))}` : row.detail}
              onPress={() => router.push(row.href)}
              testID={`search-result-${row.id}`}
            />
          ))}
          {more > 0 ? (
            <ThemedText type="hint" testID={`search-more-${app.id}`}>
              {`${more} more. Type more to narrow it down.`}
            </ThemedText>
          ) : null}
        </Group>
      ))}
      {typed && found.length === 0 && !failed ? (
        loading ? (
          <LoadingState testID="search-loading" />
        ) : (
          <ThemedText type="hint" testID="search-empty">
            Nothing saved matches that.
          </ThemedText>
        )
      ) : null}
    </ModuleScreen>
  );
}
