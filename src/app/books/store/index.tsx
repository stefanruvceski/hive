import { Stack } from 'expo-router';

import { BooksStore } from '@/modules/books/screens/store';

export default function BooksStoreRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Picco Bookstore', headerShown: false }} />
      <BooksStore />
    </>
  );
}
