import { Stack } from 'expo-router';

import { DayScreen } from '@/modules/health/screens/day';

export default function HealthDayRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Day', headerShown: false }} />
      <DayScreen />
    </>
  );
}
