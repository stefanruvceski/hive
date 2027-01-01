import { Stack } from 'expo-router';

import { BooksKey } from '@/modules/books/screens/key';

export default function BooksKeyRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'The Key', headerShown: false }} />
      <BooksKey />
    </>
  );
}
