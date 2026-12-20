import { Stack, useLocalSearchParams } from 'expo-router';

import { type SettleParams, SplitSettle } from '@/modules/split/screens/settle';

export default function SplitSettleRoute() {
  const params = useLocalSearchParams<SettleParams>();
  return (
    <>
      <Stack.Screen options={{ title: 'Settle up', headerShown: false }} />
      <SplitSettle {...params} />
    </>
  );
}
