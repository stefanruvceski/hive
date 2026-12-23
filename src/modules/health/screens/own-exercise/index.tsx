import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Chips, Field, Group, MultiChips } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { QueryGate } from '@/components/ui/query-gate';
import { SaveButton } from '@/components/ui/save-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { useTheme } from '@/hooks/use-theme';
import { goBack } from '@/utils/navigation';
import { firstParam } from '@/utils/route-params';

import { Card } from '../../components/card';
import { ExerciseThumb } from '../../components/exercise-thumb';
import { SwitchRow } from '../../components/switch-row';
import {
  type CustomExercise,
  useArchiveCustomExercise,
  useCustomExercises,
  useSaveCustomExercise,
} from '../../data/health-queries';
import { findExercises, listExercises } from '../../domain/library-search';
import { muscleName } from '../../exercises/catalog';
import { equipments, muscles } from '../../exercises/types';

const name = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Adding an exercise the library does not have, or changing one's own. */
export function OwnExerciseScreen() {
  const id = firstParam(useLocalSearchParams().id);
  const query = useCustomExercises();
  if (!id) return <OwnExerciseForm />;
  const exercise = query.data?.find((entry) => entry.id === id);
  if (exercise) return <OwnExerciseForm exercise={exercise} />;
  return (
    <ModuleScreen id="health-own" title="Your exercise">
      <QueryGate queries={[query]} id="health-own">
        <ThemedText type="stateBody">This exercise is gone.</ThemedText>
      </QueryGate>
    </ModuleScreen>
  );
}

function OwnExerciseForm({ exercise }: { exercise?: CustomExercise }) {
  const theme = useTheme();
  const save = useSaveCustomExercise();
  const archive = useArchiveCustomExercise();
  const [form, setForm] = useState({
    name: exercise?.name ?? '',
    equipment: exercise?.equipment ?? 'other',
    weights: String(exercise?.weights ?? 1),
    perSide: exercise?.perSide ?? false,
    timed: exercise?.timed ?? false,
    muscles: exercise?.muscles ?? [],
    note: exercise?.note ?? '',
    looksLike: exercise?.looksLike ?? null,
  });
  const leave = useConfirmDiscard(form);
  const guard = useSubmitGuard();
  const change = (part: Partial<typeof form>) => setForm({ ...form, ...part });
  // Library exercises whose movement could stand for this one.
  const alike = form.name.trim()
    ? findExercises(listExercises([]), { query: '', equipment: null, group: null }).filter(
        (entry) =>
          entry.id === form.looksLike ||
          form.name
            .toLowerCase()
            .split(/\s+/)
            .some((word) => word.length > 2 && entry.name.toLowerCase().includes(word)),
      )
    : [];

  const store = () =>
    guard((release) =>
      save.mutate(
        { ...form, ...(exercise ? { id: exercise.id } : {}), weights: Number(form.weights) },
        { onSuccess: () => leave(goBack), onError: release },
      ),
    );

  return (
    <ModuleScreen
      id="health-own"
      title={exercise ? 'Edit exercise' : 'New exercise'}
      error={save.isError ? 'The exercise was not saved. Try again.' : null}
      trailing={
        <SaveButton
          onPress={store}
          disabled={form.name.trim() === '' || save.isPending}
          testID="health-own-save"
        />
      }>
      <Group>
        <Field
          label="Name"
          value={form.name}
          onChangeText={(text) => change({ name: text })}
          placeholder="Lat pulldown"
          maxLength={60}
          autoFocus={!exercise}
          testID="health-own-name"
        />
        <Field
          label="Note"
          value={form.note}
          onChangeText={(note) => change({ note })}
          placeholder="Machine, seat height…"
          multiline
          maxLength={500}
          testID="health-own-note"
        />
      </Group>
      <Card title="Equipment" testID="health-own-equipment">
        <Chips
          label="Equipment"
          options={[
            { value: 'other', label: 'Machine or other' },
            ...equipments.map((value) => ({ value: value as string, label: name(value) })),
          ]}
          value={form.equipment}
          onChange={(equipment) => change({ equipment })}
          idPrefix="health-own-equipment"
        />
        <Chips
          label="Weights"
          options={[
            { value: '1', label: 'One weight' },
            { value: '2', label: 'One in each hand' },
            { value: '0', label: 'No weight' },
          ]}
          value={form.weights}
          onChange={(weights) => change({ weights })}
          idPrefix="health-own-weights"
        />
        <SwitchRow
          title="Each side on its own"
          value={form.perSide}
          onChange={(perSide) => change({ perSide })}
          testID="health-own-side"
        />
        <SwitchRow
          title="Counted in seconds"
          value={form.timed}
          onChange={(timed) => change({ timed })}
          testID="health-own-timed"
        />
      </Card>
      <Card title="Muscles" testID="health-own-muscles">
        <MultiChips
          label="Muscles"
          options={muscles.map((value) => ({ value, label: name(muscleName(value)) }))}
          value={form.muscles}
          onToggle={(value) =>
            change({
              muscles: form.muscles.includes(value)
                ? form.muscles.filter((entry) => entry !== value)
                : [...form.muscles, value],
            })
          }
          idPrefix="health-own-muscle"
        />
      </Card>
      {alike.length > 0 ? (
        <Card
          title="Looks like"
          about="Its 3D figure is shown for yours."
          testID="health-own-alike">
          <FlatList
            horizontal
            data={alike.slice(0, 20)}
            keyExtractor={(entry) => entry.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.alike}
            renderItem={({ item }) => {
              const chosen = item.id === form.looksLike;
              return (
                <Pressable
                  role="radio"
                  aria-checked={chosen}
                  aria-label={item.name}
                  onPress={() => change({ looksLike: chosen ? null : item.id })}
                  testID={`health-own-like-${item.id}`}
                  style={[styles.like, { borderColor: chosen ? theme.accentStrong : theme.clear }]}>
                  <ExerciseThumb id={item.id} />
                  <ThemedText type="tileLabel" style={styles.likeName}>
                    {item.name}
                  </ThemedText>
                </Pressable>
              );
            }}
          />
        </Card>
      ) : null}
      {exercise ? (
        <TextButton
          label="Remove from the list"
          destructive
          onPress={() =>
            guard((release) =>
              archive.mutate(exercise.id, {
                onSuccess: () => {
                  showSnackbar({ message: 'Removed. Logged workouts keep it.' });
                  // Its own page is gone too, so not one screen back but to where it was found.
                  leave(() => router.dismissTo({ pathname: '/health', params: { tab: 'train' } }));
                },
                onError: () => {
                  release();
                  showSnackbar({ message: 'Could not be removed. Try again.', tone: 'error' });
                },
              }),
            )
          }
          testID="health-own-remove"
        />
      ) : null}
    </ModuleScreen>
  );
}

const { thumb } = Layout.health;
const styles = StyleSheet.create({
  alike: { gap: Spacing.two },
  like: {
    borderWidth: 2,
    borderRadius: thumb.radius + Spacing.half,
    padding: Spacing.half,
    width: thumb.size + 3 * Spacing.two,
    alignItems: 'center',
    gap: Spacing.one,
  },
  likeName: { textAlign: 'center' },
});
