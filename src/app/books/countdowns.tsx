import { Stack } from 'expo-router';

import { BooksCountdowns } from '@/modules/books/screens/countdowns';

export default function BooksCountdownsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Countdowns', headerShown: false }} />
      <BooksCountdowns />
    </>
  );
}
