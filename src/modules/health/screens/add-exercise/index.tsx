import { useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ModuleScreen } from '@/components/ui/module-screen';
import { showSnackbar } from '@/components/ui/snackbar';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { goBack } from '@/utils/navigation';
import { firstParam } from '@/utils/route-params';

import { ExerciseList } from '../../components/exercise-list';
import { useHealthData } from '../../data/health-queries';
import { newSessionExercise, useSaveSession, useSession } from '../../data/session-queries';
import type { ListedExercise } from '../../domain/library-search';
import { addExercise } from '../../domain/session-edit';

/** Picking one more exercise for the workout that is going on. */
export function AddExerciseScreen() {
  const id = firstParam(useLocalSearchParams().session) ?? '';
  const session = useSession(id).data;
  const data = useHealthData().data;
  const save = useSaveSession();
  const { bottom } = useSafeAreaInsets();

  const pick = ({ id: exerciseId, name, perSide, timed, weights }: ListedExercise) => {
    if (!session || !data) return;
    const info = { exerciseId, name, perSide, timed, weights };
    save.mutate(addExercise(session, newSessionExercise(data, session, info)));
    showSnackbar({ message: `${name} added.` });
    goBack();
  };

  return (
    <ModuleScreen id="health-add" title="Add exercise" scrolls={false}>
      <ExerciseList
        onPick={pick}
        contentContainerStyle={[styles.content, { paddingBottom: bottom + Spacing.five }]}
        testID="health-add-list"
      />
    </ModuleScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
  },
});
