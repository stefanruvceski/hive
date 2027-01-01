import { Stack } from 'expo-router';

import { BooksMystery } from '@/modules/books/screens/mystery';

export default function BooksMysteryRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Murder mystery', headerShown: false }} />
      <BooksMystery />
    </>
  );
}
