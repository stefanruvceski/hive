import { Stack } from 'expo-router';

import { FeederHistory } from '@/modules/feeder/screens/history';

export default function FeederHistoryRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'History', headerShown: false }} />
      <FeederHistory />
    </>
  );
}
