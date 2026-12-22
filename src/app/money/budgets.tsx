import { Stack, useLocalSearchParams } from 'expo-router';

import { MoneyBudgets } from '@/modules/money/screens/budgets';
import { firstParam } from '@/utils/route-params';

export default function MoneyBudgetsRoute() {
  const params = useLocalSearchParams();
  return (
    <>
      <Stack.Screen options={{ title: 'Budgets', headerShown: false }} />
      <MoneyBudgets startMonth={firstParam(params.month)} />
    </>
  );
}
