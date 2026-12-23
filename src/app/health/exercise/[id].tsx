import { Stack } from 'expo-router';

import { ExerciseScreen } from '@/modules/health/screens/exercise';

export default function HealthExerciseRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Exercise', headerShown: false }} />
      <ExerciseScreen />
    </>
  );
}
