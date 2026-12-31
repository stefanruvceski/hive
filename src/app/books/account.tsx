import { Stack } from 'expo-router';

import { BooksAccount } from '@/modules/books/screens/account';

export default function BooksAccountRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'BOOX account', headerShown: false }} />
      <BooksAccount />
    </>
  );
}
