import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { SaveButton } from '@/components/ui/save-button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { goBack } from '@/utils/navigation';

import { ManageCategory } from './manage-category';
import { type Category, useCategories, useSaveCategory } from '../../data/queries';
import { type CategoryKind } from '../../data/schema';
import { nameTaken, normalizeName, singleEmoji } from '../../domain/categories';
import { Field, Group } from '../components/fields';
import { Gate } from '../components/gate';
import { MoneyScreen } from '../components/money-screen';

const kindOptions = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
] as const;

const spaceOptions = [
  { value: 'private', label: 'Private' },
  { value: 'business', label: 'Business' },
] as const;

/** What a category without an emoji of its own gets. */
const defaultEmoji = '🏷️';

type Props = { id?: string; space: Category['space'] };

/** Add a category, or rename one (`id`). Private has its own list; every business shares one. */
export function MoneyCategory({ id, space }: Props) {
  const categories = useCategories();
  const title = id ? 'Edit category' : 'New category';
  // The form starts from the saved category, so it waits until the list has loaded.
  if (!categories.data) {
    return (
      <MoneyScreen id="money-category" title={title}>
        <Gate queries={[categories]} id="money-category">
          {null}
        </Gate>
      </MoneyScreen>
    );
  }
  if (id && !categories.data.some((c) => c.id === id)) {
    return (
      <MoneyScreen id="money-category" title={title}>
        <ThemedText role="alert" testID="money-category-missing">
          This category no longer exists.
        </ThemedText>
      </MoneyScreen>
    );
  }
  // Keyed by id: opening another category on the same screen starts a fresh form.
  return (
    <CategoryForm
      key={id ?? `new-${space}`}
      categories={categories.data}
      id={id}
      startSpace={space}
      title={title}
    />
  );
}

function CategoryForm({
  categories,
  id,
  startSpace,
  title,
}: {
  categories: Category[];
  id?: string;
  startSpace: Category['space'];
  title: string;
}) {
  const save = useSaveCategory();
  const guard = useSubmitGuard();
  const editing = categories.find((c) => c.id === id) ?? null;
  const [space, setSpace] = useState(editing?.space ?? startSpace);
  const [kind, setKind] = useState<CategoryKind>(editing?.kind ?? 'expense');
  const [name, setName] = useState(editing?.name ?? '');
  const [emoji, setEmoji] = useState(editing?.emoji ?? defaultEmoji);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const clean = normalizeName(name);
    if (!clean) return setError('A category needs a name.');
    const others = categories.filter((c) => c.space === space && c.id !== editing?.id);
    if (nameTaken(others, kind, clean)) return setError('That name is already used.');
    const symbol = emoji.trim() ? singleEmoji(emoji) : defaultEmoji;
    if (symbol === null) return setError('Use one emoji for the icon.');
    setError(null);
    guard((release) =>
      save.mutate(
        { id: editing?.id, space, kind, name: clean, emoji: symbol },
        {
          onSuccess: () => goBack(),
          onError: () => {
            release();
            setError('Could not save. Try again.');
          },
        },
      ),
    );
  };

  return (
    <MoneyScreen
      id="money-category"
      title={title}
      error={error}
      trailing={
        <SaveButton onPress={submit} disabled={save.isPending} testID="money-category-save" />
      }>
      {editing ? null : (
        <>
          <SegmentedControl
            options={spaceOptions}
            value={space}
            onChange={setSpace}
            label="Category list"
            testID="money-category-space"
          />
          <SegmentedControl
            options={kindOptions}
            value={kind}
            onChange={setKind}
            label="Category type"
            testID="money-category-kind"
          />
        </>
      )}
      <Group title="Category">
        <Field
          label="Emoji"
          value={emoji}
          onChangeText={setEmoji}
          // One emoji can be up to 14 code units (a family with skin tones); Save checks it is one.
          maxLength={32}
          selectTextOnFocus
          autoCorrect={false}
          testID="money-category-emoji"
        />
        <Field
          label="Name"
          value={name}
          onChangeText={setName}
          placeholder="Name"
          testID="money-category-name"
        />
      </Group>
      {editing ? (
        <ManageCategory
          category={editing}
          siblings={categories.filter(
            (c) => c.space === editing.space && c.kind === editing.kind && !c.archivedAt,
          )}
          onError={setError}
        />
      ) : null}
    </MoneyScreen>
  );
}
