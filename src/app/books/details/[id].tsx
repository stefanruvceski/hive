import { Stack, useLocalSearchParams } from 'expo-router';

import { BooksDetails } from '@/modules/books/screens/details';
import { firstParam } from '@/utils/route-params';

export default function BooksDetailsRoute() {
  const params = useLocalSearchParams();
  return (
    <>
      <Stack.Screen options={{ title: 'Title and author', headerShown: false }} />
      <BooksDetails id={firstParam(params.id) ?? ''} />
    </>
  );
}
