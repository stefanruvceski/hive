import { Stack, useLocalSearchParams } from 'expo-router';

import { MoneyCategory } from '@/modules/money/screens/category';
import { firstParam } from '@/utils/route-params';

export default function MoneyCategoryRoute() {
  const params = useLocalSearchParams();
  const id = firstParam(params.id);
  const space = firstParam(params.space);
  return (
    <>
      <Stack.Screen
        options={{ title: id ? 'Edit category' : 'New category', headerShown: false }}
      />
      <MoneyCategory id={id} space={space === 'business' ? 'business' : 'private'} />
    </>
  );
}
