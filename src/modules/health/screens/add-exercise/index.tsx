import { useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/ui/empty-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { QueryGate } from '@/components/ui/query-gate';
import { showSnackbar } from '@/components/ui/snackbar';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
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
  const sessionQuery = useSession(id);
  const healthQuery = useHealthData();
  const session = sessionQuery.data;
  const data = healthQuery.data;
  const save = useSaveSession();
  const guard = useSubmitGuard();
  const { bottom } = useSafeAreaInsets();

  const pick = ({ id: exerciseId, name, perSide, timed, weights }: ListedExercise) => {
    if (!session || !data) return;
    const info = { exerciseId, name, perSide, timed, weights };
    guard((release) => {
      save.mutate(addExercise(session, newSessionExercise(data, session, info)), {
        onSuccess: () => {
          showSnackbar({ message: `${name} added.` });
          goBack();
        },
        onError: () => {
          release();
          showSnackbar({ message: `${name} could not be added. Try again.`, tone: 'error' });
        },
      });
    });
  };

  return (
    <ModuleScreen id="health-add" title="Add exercise" scrolls={false}>
      <QueryGate queries={[sessionQuery, healthQuery]} id="health-add">
        {session ? (
          <ExerciseList
            onPick={pick}
            contentContainerStyle={[styles.content, { paddingBottom: bottom + Spacing.five }]}
            testID="health-add-list"
          />
        ) : (
          <EmptyState title="This workout is gone" testID="health-add-gone" />
        )}
      </QueryGate>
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
