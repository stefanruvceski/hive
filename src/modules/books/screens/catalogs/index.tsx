import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Field, Group, LinkRow } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { useSubmitGuard } from '@/hooks/use-submit-guard';

import {
  catalogProblemText,
  isCatalogError,
  useAddCatalog,
  useCatalogs,
} from '../../data/catalog-queries';

/** Free books, and a catalog that is known to work. */
const GUTENBERG = { title: 'Project Gutenberg', url: 'https://www.gutenberg.org/ebooks.opds/' };

const open = (id: string) => router.push({ pathname: '/books/catalog/[id]', params: { id } });

/** The user's OPDS catalogs, and adding one. */
export function BooksCatalogs() {
  const catalogs = useCatalogs();
  const add = useAddCatalog();
  const guard = useSubmitGuard();
  const [url, setUrl] = useState('');
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const hasGutenberg = catalogs.data?.some((catalog) => catalog.url === GUTENBERG.url) ?? true;

  const submit = (input: { url: string; user: string; password: string }) =>
    guard((release) => {
      setError(null);
      add.mutate(input, {
        onSuccess: (id) => {
          setUrl('');
          setUser('');
          setPassword('');
          open(id);
        },
        onError: (problem) =>
          setError(
            isCatalogError(problem)
              ? catalogProblemText[problem.problem]
              : 'Could not add the catalog. Try again.',
          ),
        onSettled: release,
      });
    });

  return (
    <ModuleScreen id="books-catalogs" title="Catalogs" error={error}>
      <QueryGate queries={[catalogs]} id="books-catalogs">
        {catalogs.data?.length ? (
          <Group title="Your catalogs">
            {catalogs.data.map(({ id, title }) => (
              <LinkRow
                key={id}
                title={title}
                onPress={() => open(id)}
                testID={`books-catalog-${id}`}
              />
            ))}
          </Group>
        ) : null}
        {hasGutenberg ? null : (
          <Group title="A good start">
            <LinkRow
              title={GUTENBERG.title}
              value="Add"
              onPress={() => submit({ url: GUTENBERG.url, user: '', password: '' })}
              testID="books-catalogs-gutenberg"
            />
          </Group>
        )}
        <Group title="Add a catalog">
          <ThemedText type="footnote">
            The OPDS address of a library, a shop or your own Calibre. It has to start with https.
          </ThemedText>
          <Field
            label="Address"
            value={url}
            onChangeText={setUrl}
            placeholder="https://example.com/opds"
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={500}
            testID="books-catalogs-url"
          />
          <Field
            label="User name, if it asks for one"
            value={user}
            onChangeText={setUser}
            autoCapitalize="none"
            autoCorrect={false}
            testID="books-catalogs-user"
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            testID="books-catalogs-password"
          />
        </Group>
        <PrimaryButton
          label={add.isPending ? 'Opening…' : 'Add catalog'}
          disabled={add.isPending || !url.trim()}
          onPress={() => submit({ url, user, password })}
          testID="books-catalogs-add"
        />
      </QueryGate>
    </ModuleScreen>
  );
}
