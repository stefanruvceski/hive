import { Stack, useLocalSearchParams } from 'expo-router';

import { MoneyBusiness } from '@/modules/money/screens/business';
import { firstParam } from '@/utils/route-params';

export default function MoneyBusinessRoute() {
  const params = useLocalSearchParams();
  const id = firstParam(params.id);
  return (
    <>
      <Stack.Screen
        options={{ title: id ? 'Edit business' : 'New business', headerShown: false }}
      />
      <MoneyBusiness id={id} />
    </>
  );
}
