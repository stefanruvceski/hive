import { Stack, useLocalSearchParams } from 'expo-router';

import { HabitsEdit } from '@/modules/habits/screens/edit';
import { firstParam } from '@/utils/route-params';

export default function HabitsEditRoute() {
  const params = useLocalSearchParams();
  const id = firstParam(params.id) ?? '';
  return (
    <>
      <Stack.Screen options={{ title: 'Edit habit', headerShown: false }} />
      <HabitsEdit id={id} />
    </>
  );
}
