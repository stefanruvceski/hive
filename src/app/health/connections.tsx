import { Stack } from 'expo-router';

import { ConnectionsScreen } from '@/modules/health/screens/connections';

export default function HealthConnectionsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Watch and services', headerShown: false }} />
      <ConnectionsScreen />
    </>
  );
}
