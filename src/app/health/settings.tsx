import { Stack } from 'expo-router';

import { HealthSettingsScreen } from '@/modules/health/screens/settings';

export default function HealthSettingsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Health settings', headerShown: false }} />
      <HealthSettingsScreen />
    </>
  );
}
