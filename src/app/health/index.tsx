import { Stack } from 'expo-router';

import { HealthHome } from '@/modules/health/screens/home';

export default function HealthRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Health', headerShown: false }} />
      <HealthHome />
    </>
  );
}
