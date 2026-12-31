import { Stack, useLocalSearchParams } from 'expo-router';

import { BooksCatalog } from '@/modules/books/screens/catalog';
import { firstParam } from '@/utils/route-params';

export default function BooksCatalogRoute() {
  const params = useLocalSearchParams();
  return (
    <>
      <Stack.Screen options={{ title: 'Catalog', headerShown: false }} />
      <BooksCatalog id={firstParam(params.id) ?? ''} at={firstParam(params.at)} />
    </>
  );
}
