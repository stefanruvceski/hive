import { Stack, useLocalSearchParams } from 'expo-router';

import { SplitGroup } from '@/modules/split/screens/group';

export default function SplitGroupRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ title: 'Group', headerShown: false }} />
      <SplitGroup id={id ?? ''} />
    </>
  );
}
