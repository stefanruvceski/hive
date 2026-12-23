import { Stack } from 'expo-router';

import { WorkoutScreen } from '@/modules/health/screens/workout';

export default function HealthWorkoutRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Workout', headerShown: false }} />
      <WorkoutScreen />
    </>
  );
}
