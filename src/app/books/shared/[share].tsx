import { Stack, useLocalSearchParams } from 'expo-router';

import { BooksShared } from '@/modules/books/screens/shared';
import { firstParam } from '@/utils/route-params';

export default function BooksSharedRoute() {
  const params = useLocalSearchParams();
  return (
    <>
      <Stack.Screen options={{ title: 'Shared with Hive', headerShown: false }} />
      <BooksShared share={firstParam(params.share) ?? ''} />
    </>
  );
}
