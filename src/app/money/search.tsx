import { Stack, useLocalSearchParams } from 'expo-router';

import { MoneySearch } from '@/modules/money/screens/search';
import { firstParam } from '@/utils/route-params';

export default function MoneySearchRoute() {
  const params = useLocalSearchParams();
  return (
    <>
      <Stack.Screen options={{ title: 'Search', headerShown: false }} />
      <MoneySearch category={firstParam(params.category)} month={firstParam(params.month)} />
    </>
  );
}
