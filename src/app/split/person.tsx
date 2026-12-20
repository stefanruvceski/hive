import { Stack, useLocalSearchParams } from 'expo-router';

import { SplitPerson } from '@/modules/split/screens/person';
import { firstParam } from '@/utils/route-params';

export default function SplitPersonRoute() {
  const params = useLocalSearchParams();
  const id = firstParam(params.id) ?? '';
  return (
    <>
      <Stack.Screen options={{ title: 'Person', headerShown: false }} />
      <SplitPerson id={id} />
    </>
  );
}
