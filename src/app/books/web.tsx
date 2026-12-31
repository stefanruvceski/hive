import { Stack } from 'expo-router';

import { BooksWeb } from '@/modules/books/screens/web';

export default function BooksWebRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Send a web page', headerShown: false }} />
      <BooksWeb />
    </>
  );
}
