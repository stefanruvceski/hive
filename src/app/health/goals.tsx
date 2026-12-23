import { Stack } from 'expo-router';

import { GoalsScreen } from '@/modules/health/screens/goals';

export default function HealthGoalsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Rings and targets', headerShown: false }} />
      <GoalsScreen />
    </>
  );
}
