import { useState } from 'react';
import { Alert } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { TextButton } from '@/components/ui/text-button';
import { goBack } from '@/utils/navigation';

import { type Category, useMergeCategory, useReorderCategories } from '../../data/queries';
import { movedOrder } from '../../domain/categories';
import { Chips, Group } from '../components/fields';

type Props = {
  category: Category;
  /** The live categories of the same list and kind, in order; the category itself among them. */
  siblings: Category[];
  onError: (error: string | null) => void;
};

/** Moves a category up or down its list, or merges it into another one. */
export function ManageCategory({ category, siblings, onError }: Props) {
  const reorder = useReorderCategories();
  const merge = useMergeCategory();
  const [into, setInto] = useState<string | null>(null);
  const ids = siblings.map((c) => c.id);
  const place = ids.indexOf(category.id);
  const others = siblings.filter((c) => c.id !== category.id);
  const target = others.find((c) => c.id === into);

  const move = (by: -1 | 1) => {
    onError(null);
    reorder.mutate(movedOrder(ids, category.id, by), {
      onError: () => onError('Could not move it. Try again.'),
    });
  };
  const confirmMerge = (kept: Category) =>
    Alert.alert(
      `Merge ${category.name} into ${kept.name}?`,
      `Its entries, rules and shops move to ${kept.name} and ${category.name} is removed. This cannot be undone. If both have a budget, ${kept.name} keeps its own.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Merge',
          style: 'destructive',
          onPress: () =>
            merge.mutate(
              { from: category.id, into: kept.id },
              {
                onSuccess: () => goBack(),
                onError: () => onError('Could not merge. Nothing was changed.'),
              },
            ),
        },
      ],
    );

  if (others.length === 0) return null;
  return (
    <>
      {place >= 0 ? (
        <Group title="Place in the list">
          <ThemedText type="footnote" themeColor="textTertiary" testID="money-category-place">
            {`${place + 1} of ${ids.length}`}
          </ThemedText>
          <TextButton
            label="Move up"
            align="start"
            disabled={place === 0}
            onPress={() => move(-1)}
            testID="money-category-up"
          />
          <TextButton
            label="Move down"
            align="start"
            disabled={place === ids.length - 1}
            onPress={() => move(1)}
            testID="money-category-down"
          />
        </Group>
      ) : null}
      <Group title="Merge into another">
        <Chips
          options={others.map((c) => ({ value: c.id, label: `${c.emoji} ${c.name}` }))}
          value={into}
          onChange={setInto}
          label="Merge into"
          idPrefix="money-category-into"
        />
        <TextButton
          label={target ? `Merge into ${target.name}` : 'Merge'}
          destructive
          align="start"
          disabled={!target}
          onPress={() => target && confirmMerge(target)}
          testID="money-category-merge"
        />
      </Group>
    </>
  );
}
