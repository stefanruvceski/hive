import { Stack } from 'expo-router';

import { NewWorkoutsScreen } from '@/modules/health/screens/new-workouts';

export default function HealthNewWorkoutsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'New workouts', headerShown: false }} />
      <NewWorkoutsScreen />
    </>
  );
}
