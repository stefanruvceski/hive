import { Stack } from 'expo-router';

import { ShareScreen } from '@/modules/health/screens/share';

export default function HealthShareRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Share', headerShown: false }} />
      <ShareScreen />
    </>
  );
}
