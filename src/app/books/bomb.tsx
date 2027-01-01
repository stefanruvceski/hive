import { Stack } from 'expo-router';

import { BooksBomb } from '@/modules/books/screens/bomb';

export default function BooksBombRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Bomb squad', headerShown: false }} />
      <BooksBomb />
    </>
  );
}
