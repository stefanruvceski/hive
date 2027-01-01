import { Stack } from 'expo-router';

import { BooksBooth } from '@/modules/books/screens/booth';

export default function BooksBoothRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Photo booth', headerShown: false }} />
      <BooksBooth />
    </>
  );
}
