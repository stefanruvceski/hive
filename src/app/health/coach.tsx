import { Stack } from 'expo-router';

import { CoachScreen } from '@/modules/health/screens/coach';

export default function HealthCoachRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Coach', headerShown: false }} />
      <CoachScreen />
    </>
  );
}
