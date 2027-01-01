import { Stack, useLocalSearchParams } from 'expo-router';

import { BooksJacket } from '@/modules/books/screens/jacket';
import { firstParam } from '@/utils/route-params';

export default function BooksJacketRoute() {
  const params = useLocalSearchParams();
  return (
    <>
      <Stack.Screen options={{ title: 'Cover on the lock screen', headerShown: false }} />
      <BooksJacket id={firstParam(params.id) ?? ''} />
    </>
  );
}
