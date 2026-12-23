import { Stack } from 'expo-router';

import { YourWeek } from '@/screens/week';

export default function WeekRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Your week', headerShown: false }} />
      <YourWeek />
    </>
  );
}
