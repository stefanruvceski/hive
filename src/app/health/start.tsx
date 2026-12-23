import { Stack } from 'expo-router';

import { StartScreen } from '@/modules/health/screens/start';

export default function HealthStartRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Workout', headerShown: false }} />
      <StartScreen />
    </>
  );
}
