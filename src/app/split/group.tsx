import { Stack, useLocalSearchParams } from 'expo-router';

import { SplitGroup } from '@/modules/split/screens/group';
import { firstParam } from '@/utils/route-params';

export default function SplitGroupRoute() {
  const params = useLocalSearchParams();
  const id = firstParam(params.id) ?? '';
  return (
    <>
      <Stack.Screen options={{ title: 'Group', headerShown: false }} />
      <SplitGroup id={id} />
    </>
  );
}
