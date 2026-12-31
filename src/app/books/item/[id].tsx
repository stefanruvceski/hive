import { Stack, useLocalSearchParams } from 'expo-router';

import { BooksItem } from '@/modules/books/screens/item';
import { firstParam } from '@/utils/route-params';

export default function BooksItemRoute() {
  const params = useLocalSearchParams();
  return (
    <>
      <Stack.Screen options={{ title: 'Book', headerShown: false }} />
      <BooksItem id={firstParam(params.id) ?? ''} />
    </>
  );
}
