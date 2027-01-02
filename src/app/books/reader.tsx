import { Stack } from 'expo-router';

import { BooksReader } from '@/modules/books/screens/reader';

export default function BooksReaderRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Connect the Picco', headerShown: false }} />
      <BooksReader />
    </>
  );
}
