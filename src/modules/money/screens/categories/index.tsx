import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassButton } from '@/components/ui/glass-button';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeRow, type SwipeRowActions } from '@/components/ui/swipe-row';
import { Layout } from '@/constants/theme';
import { type SwipeSide } from '@/utils/swipe';

import { type Category, useArchiveCategory, useCategories } from '../../data/queries';
import { nameTaken } from '../../domain/categories';
import { Group } from '../components/fields';
import { Gate } from '../components/gate';
import { MoneyScreen } from '../components/money-screen';
import { useMoneyView } from '../components/use-money-view';

/** The categories of the open space: a list; the + adds one and a row opens it. */
export function MoneyCategories() {
  const categories = useCategories();
  const scope = useMoneyView();
  const startSpace = scope.view === 'all' || scope.view === 'private' ? 'private' : 'business';
  const [space, setSpace] = useState<Category['space'] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = space ?? startSpace;
  return (
    <MoneyScreen
      id="money-categories"
      title="Categories"
      error={error}
      trailing={
        <GlassButton
          icon={{ ios: 'plus', android: 'add', web: 'add' }}
          label="Add category"
          onPress={() => router.push({ pathname: '/money/category', params: { space: shown } })}
          testID="money-categories-add"
        />
      }>
      <Gate queries={[categories, ...scope.queries]} id="money-categories">
        <SegmentedControl
          options={spaceOptions}
          value={shown}
          onChange={setSpace}
          label="Category list"
          testID="money-categories-space"
        />
        <CategoryList
          categories={(categories.data ?? []).filter((c) => c.space === shown)}
          onError={setError}
        />
      </Gate>
    </MoneyScreen>
  );
}

const spaceOptions = [
  { value: 'private', label: 'Private' },
  { value: 'business', label: 'Business' },
] as const;

const archiveIcon = { ios: 'archivebox', android: 'archive', web: 'archive' } as const;
const restoreIcon = { ios: 'arrow.uturn.backward', android: 'restore', web: 'restore' } as const;

function CategoryList({
  categories,
  onError,
}: {
  categories: Category[];
  onError: (error: string | null) => void;
}) {
  const archive = useArchiveCategory();
  const [open, setOpen] = useState<{ id: string; side: SwipeSide } | null>(null);
  const edit = (id: string) => router.push({ pathname: '/money/category', params: { id } });
  const toggle = (category: Category) => {
    if (category.archivedAt && nameTaken(categories, category.kind, category.name)) {
      return onError(
        `There is another ${category.name} now. Rename one of them, then restore this one.`,
      );
    }
    onError(null);
    archive.mutate({ id: category.id, archived: !category.archivedAt });
  };
  return (
    <>
      {(['expense', 'income'] as const).map((section) => (
        <Group key={section} title={section === 'expense' ? 'Expenses' : 'Income'}>
          {categories.some((c) => c.kind === section) ? null : (
            <ThemedText themeColor="textTertiary" testID={`money-categories-empty-${section}`}>
              {section === 'expense' ? 'No expense categories yet.' : 'No income categories yet.'}
            </ThemedText>
          )}
          {categories
            .filter((c) => c.kind === section)
            .map((c) => (
              <SwipeRow
                key={c.id}
                open={open?.id === c.id ? open.side : null}
                onOpenChange={(side) => setOpen(side ? { id: c.id, side } : null)}
                onEdit={() => edit(c.id)}
                onArchive={() => toggle(c)}
                archiveLabel={c.archivedAt ? 'Restore' : 'Archive'}
                archiveIcon={c.archivedAt ? restoreIcon : archiveIcon}
                enabled
                name={c.name}
                testID={`money-category-${c.id}`}>
                {(actions) => (
                  <CategoryRow category={c} actions={actions} onPress={() => edit(c.id)} />
                )}
              </SwipeRow>
            ))}
        </Group>
      ))}
    </>
  );
}

function CategoryRow({
  category,
  actions,
  onPress,
}: {
  category: Category;
  actions: SwipeRowActions;
  onPress: () => void;
}) {
  const ripple = useRipple();
  const { id, name, emoji, archivedAt } = category;
  return (
    <Pressable
      role="button"
      aria-label={`Edit ${name}${archivedAt ? ', archived' : ''}`}
      {...actions}
      onPress={onPress}
      android_ripple={ripple}
      testID={`money-category-edit-${id}`}
      style={({ pressed }) => [styles.row, pressFade(pressed)]}>
      <ThemedText themeColor={archivedAt ? 'textTertiary' : 'text'}>
        {`${emoji} ${name}${archivedAt ? ' (archived)' : ''}`}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: Layout.minTouchAndroid, justifyContent: 'center' },
});
