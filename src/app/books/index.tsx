import { Stack } from 'expo-router';

import { BooksHome } from '@/modules/books/screens/home';

export default function BooksHomeRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Picco', headerShown: false }} />
      <BooksHome />
    </>
  );
}
