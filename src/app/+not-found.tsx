import { Stack } from 'expo-router';

import { NotFound } from '@/screens/not-found';

export default function NotFoundRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Page not found', headerShown: false }} />
      <NotFound />
    </>
  );
}
