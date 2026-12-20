import { Stack, useLocalSearchParams } from 'expo-router';

import { type SettleParams, SplitSettle } from '@/modules/split/screens/settle';
import { firstParam } from '@/utils/route-params';

export default function SplitSettleRoute() {
  const raw = useLocalSearchParams();
  const params: SettleParams = {
    groupId: firstParam(raw.groupId),
    id: firstParam(raw.id),
    fromId: firstParam(raw.fromId),
    toId: firstParam(raw.toId),
    amount: firstParam(raw.amount),
  };
  return (
    <>
      <Stack.Screen options={{ title: 'Settle up', headerShown: false }} />
      <SplitSettle {...params} />
    </>
  );
}
