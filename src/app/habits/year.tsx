import { Stack } from 'expo-router';

import { HabitsHistory } from '@/modules/habits/screens/history';

/** History, opened on the year. */
export default function HabitsYearRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'History', headerShown: false }} />
      <HabitsHistory initialView="year" />
    </>
  );
}
