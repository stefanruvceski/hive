import { Stack } from 'expo-router';

import { BooksWallpapers } from '@/modules/books/screens/wallpapers';

export default function BooksWallpapersRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Wallpapers', headerShown: false }} />
      <BooksWallpapers />
    </>
  );
}
