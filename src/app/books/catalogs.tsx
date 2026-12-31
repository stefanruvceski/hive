import { Stack } from 'expo-router';

import { BooksCatalogs } from '@/modules/books/screens/catalogs';

export default function BooksCatalogsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Catalogs', headerShown: false }} />
      <BooksCatalogs />
    </>
  );
}
