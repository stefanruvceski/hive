import { Stack, useLocalSearchParams } from 'expo-router';

import { MoneyRule } from '@/modules/money/screens/rule';
import { firstParam } from '@/utils/route-params';

export default function MoneyRuleRoute() {
  const params = useLocalSearchParams();
  const id = firstParam(params.id);
  return (
    <>
      <Stack.Screen options={{ title: id ? 'Edit rule' : 'New rule', headerShown: false }} />
      <MoneyRule id={id} />
    </>
  );
}
