import { Stack } from 'expo-router';

import { FeederSettings } from '@/modules/feeder/screens/settings';

export default function FeederSettingsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Settings', headerShown: false }} />
      <FeederSettings />
    </>
  );
}
