import { type ReactElement, useDeferredValue, useState } from 'react';
import { FlatList, type RefreshControlProps, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Chips } from '@/components/ui/form-fields';
import { SearchField } from '@/components/ui/search-field';
import { Layout, Spacing } from '@/constants/theme';
import { countLabel } from '@/utils/plural';

import { ExerciseRow } from './exercise-row';
import { useCustomExercises } from '../data/health-queries';
import {
  type ExerciseFilter,
  findExercises,
  listExercises,
  type ListedExercise,
} from '../domain/library-search';
import { muscleGroups } from '../exercises/catalog';

type EquipmentChoice = NonNullable<ExerciseFilter['equipment']> | 'all';

const equipmentChips: readonly { value: EquipmentChoice; label: string }[] = [
  { value: 'kettlebell', label: 'Kettlebell' },
  { value: 'bodyweight', label: 'Bodyweight' },
  { value: 'dumbbell', label: 'Dumbbell' },
  { value: 'barbell', label: 'Barbell' },
  { value: 'pull-up bar', label: 'Pull-up bar' },
  { value: 'mobility', label: 'Mobility' },
  { value: 'own', label: 'Yours' },
  { value: 'all', label: 'All' },
];

type GroupChoice = (typeof muscleGroups)[number] | 'all';
const groupChips: readonly { value: GroupChoice; label: string }[] = [
  { value: 'all', label: 'Whole body' },
  ...muscleGroups.map((group) => ({ value: group, label: group })),
];

type Props = {
  onPick: (exercise: ListedExercise) => void;
  /** Above the search field. */
  header?: ReactElement;
  /** Under the search field and the chips, when nothing is found. */
  empty?: ReactElement;
  contentContainerStyle: object;
  refreshControl?: ReactElement<RefreshControlProps>;
  testID: string;
};

/** The whole library with search and filters; kettlebells first. */
export function ExerciseList({
  onPick,
  header,
  empty,
  contentContainerStyle,
  refreshControl,
  testID,
}: Props) {
  const own = useCustomExercises().data ?? [];
  const [query, setQuery] = useState('');
  const [equipment, setEquipment] = useState<EquipmentChoice>('kettlebell');
  const [group, setGroup] = useState<GroupChoice>('all');
  // Typing stays smooth while the list catches up.
  const words = useDeferredValue(query);
  const found = findExercises(listExercises(own), {
    query: words,
    // A search looks everywhere: who types "pull-up" does not think of a filter.
    equipment: equipment === 'all' || words.trim() !== '' ? null : equipment,
    group: group === 'all' ? null : group,
  });

  return (
    <FlatList
      data={found}
      keyExtractor={(exercise) => exercise.id}
      renderItem={({ item }) => <ExerciseRow exercise={item} onPress={onPick} />}
      ItemSeparatorComponent={Separator}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={refreshControl}
      initialNumToRender={8}
      windowSize={7}
      contentContainerStyle={contentContainerStyle}
      ListHeaderComponentStyle={styles.header}
      ListHeaderComponent={
        <>
          {header}
          <SearchField
            label="Search exercises"
            placeholder="Search exercises"
            value={query}
            onChangeText={setQuery}
            testID="health-search"
          />
          <Chips
            label="Equipment"
            options={equipmentChips}
            value={equipment}
            onChange={setEquipment}
            idPrefix="health-equipment"
            maxRows={1}
          />
          <Chips
            label="Muscles"
            options={groupChips}
            value={group}
            onChange={setGroup}
            idPrefix="health-muscles"
            maxRows={1}
          />
          <ThemedText type="hint" role="status" testID="health-found">
            {countLabel(found.length, 'exercise')}
          </ThemedText>
        </>
      }
      ListEmptyComponent={
        empty ?? (
          <ThemedText type="stateBody">Nothing by that name. Try a muscle, like “back”.</ThemedText>
        )
      }
      testID={testID}
    />
  );
}

const Separator = () => <View style={styles.separator} />;

const styles = StyleSheet.create({
  header: { gap: Layout.sectionGap, marginBottom: Spacing.one },
  separator: { height: Spacing.two },
});
