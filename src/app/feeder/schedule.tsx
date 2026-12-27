import { Stack } from 'expo-router';

import { FeederSchedule } from '@/modules/feeder/screens/schedule';

export default function FeederScheduleRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Schedule', headerShown: false }} />
      <FeederSchedule />
    </>
  );
}
