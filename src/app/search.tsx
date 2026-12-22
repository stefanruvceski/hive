import { Stack } from 'expo-router';

import { Search } from '@/screens/search';

export default function SearchRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Search', headerShown: false }} />
      <Search />
    </>
  );
}
