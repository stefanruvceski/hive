import { Stack } from 'expo-router';

import { HabitsHistory } from '@/modules/habits/screens/history';

export default function HabitsHistoryRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'History', headerShown: false }} />
      <HabitsHistory />
    </>
  );
}
