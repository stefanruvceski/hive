import { Stack } from 'expo-router';

import { OwnExerciseScreen } from '@/modules/health/screens/own-exercise';

export default function HealthOwnExerciseRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Your exercise', headerShown: false }} />
      <OwnExerciseScreen />
    </>
  );
}
