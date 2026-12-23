import { Stack } from 'expo-router';

import { WorkoutsScreen } from '@/modules/health/screens/workouts';

export default function HealthWorkoutsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Your workouts', headerShown: false }} />
      <WorkoutsScreen />
    </>
  );
}
