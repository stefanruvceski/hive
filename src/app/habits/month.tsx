import { Stack } from 'expo-router';

import { HabitsHistory } from '@/modules/habits/screens/history';

/** History, opened on the month. */
export default function HabitsMonthRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'History', headerShown: false }} />
      <HabitsHistory initialView="month" />
    </>
  );
}
