import { Stack } from 'expo-router';

import { DoneScreen } from '@/modules/health/screens/done';

export default function HealthDoneRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Workout done', headerShown: false }} />
      <DoneScreen />
    </>
  );
}
