import { Stack, useLocalSearchParams } from 'expo-router';

import { SplitPerson } from '@/modules/split/screens/person';

export default function SplitPersonRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ title: 'Person', headerShown: false }} />
      <SplitPerson id={id ?? ''} />
    </>
  );
}
