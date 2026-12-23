import { Stack } from 'expo-router';

import { AddExerciseScreen } from '@/modules/health/screens/add-exercise';

export default function HealthAddExerciseRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Add exercise', headerShown: false }} />
      <AddExerciseScreen />
    </>
  );
}
