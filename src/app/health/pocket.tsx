import { Stack } from 'expo-router';

import { PocketScreen } from '@/modules/health/screens/pocket';

export default function HealthPocketRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Pocket trainer', headerShown: false }} />
      <PocketScreen />
    </>
  );
}
