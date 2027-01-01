import { Stack } from 'expo-router';

import { BooksGhost } from '@/modules/books/screens/ghost';

export default function BooksGhostRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Ghost photo', headerShown: false }} />
      <BooksGhost />
    </>
  );
}
