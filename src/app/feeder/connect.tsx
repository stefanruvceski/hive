import { Stack } from 'expo-router';

import { FeederConnect } from '@/modules/feeder/screens/connect';

export default function FeederConnectRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Connect', headerShown: false }} />
      <FeederConnect />
    </>
  );
}
