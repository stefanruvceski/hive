import { Stack, useLocalSearchParams } from 'expo-router';

import { BooksStore } from '@/modules/books/screens/store';
import { firstParam } from '@/utils/route-params';

export default function BooksStoreCategoryRoute() {
  const params = useLocalSearchParams();
  return (
    <>
      <Stack.Screen options={{ title: 'Picco Bookstore', headerShown: false }} />
      <BooksStore category={Number(firstParam(params.category)) || undefined} />
    </>
  );
}
