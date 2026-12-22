import { Stack, useLocalSearchParams } from 'expo-router';

import { HabitsDetail } from '@/modules/habits/screens/detail';
import { firstParam } from '@/utils/route-params';

export default function HabitsDetailRoute() {
  const params = useLocalSearchParams();
  const id = firstParam(params.id) ?? '';
  return (
    <>
      <Stack.Screen options={{ title: 'Habit', headerShown: false }} />
      <HabitsDetail id={id} />
    </>
  );
}
