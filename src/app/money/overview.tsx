import { Stack, useLocalSearchParams } from 'expo-router';

import { MoneyOverview } from '@/modules/money/screens/overview';
import { firstParam } from '@/utils/route-params';

export default function MoneyOverviewRoute() {
  const params = useLocalSearchParams();
  return (
    <>
      <Stack.Screen options={{ title: 'Overview', headerShown: false }} />
      <MoneyOverview startMonth={firstParam(params.month)} />
    </>
  );
}
