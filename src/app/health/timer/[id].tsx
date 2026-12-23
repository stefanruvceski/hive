import { Stack } from 'expo-router';

import { TimerScreen } from '@/modules/health/screens/timer';

export default function HealthTimerRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Timer', headerShown: false }} />
      <TimerScreen />
    </>
  );
}
